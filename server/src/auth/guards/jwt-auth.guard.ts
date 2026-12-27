import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { DataSource } from 'typeorm';
import { ROLES_KEY, type AppRole } from '../roles.js';
import type { FilialScope } from '../../filials/filial-scope.js';
import { FilialScopeService } from '../../filials/filial-scope.service.js';

export interface JwtPayload {
  sub: number;
  email: string;
  role: AppRole;
  /** Token berilgan vaqt (soniya); jsonwebtoken o'zi qo'yadi. */
  iat?: number;
  /** Yoshulli boshqa xodim paneliga kirganda: Yoshullining id si. */
  imp?: number;
}

type SessionRow = { isActive: boolean; role: string; passwordChangedAt: Date | null };

/**
 * Xodim tokeni hali ham amal qiladimi: hisob o'chirilmagan, roli o'zgarmagan va token
 * paroldan keyin berilgan bo'lishi kerak. Aks holda bloklangan xodim 1 kungacha kirib yuraveradi.
 */
export function staffSessionValid(payload: Pick<JwtPayload, 'role' | 'iat'>, row: SessionRow | undefined): boolean {
  if (!row || !row.isActive || row.role !== payload.role) return false;
  if (row.passwordChangedAt && typeof payload.iat === 'number') {
    // iat soniyada: parol o'zgargan soniyadan oldin berilgan token bekor.
    if (Math.floor(new Date(row.passwordChangedAt).getTime() / 1000) > payload.iat) return false;
  }
  return true;
}

export type AuthenticatedRequest = Request & {
  user?: JwtPayload;
  /** So'rov ko'radigan filiallar (`X-Filial` sarlavhasi bo'yicha); o'quvchi tokenida bo'lmaydi. */
  filial?: FilialScope;
};

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly reflector: Reflector,
    @Optional() private readonly filialScope?: FilialScopeService,
    @Optional() private readonly dataSource?: DataSource,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authHeader = request.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Avtorizatsiya talab qilinadi.');
    }

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(
        authHeader.substring(7),
      );
    } catch {
      throw new UnauthorizedException('Token yaroqsiz yoki muddati tugagan.');
    }

    if (this.dataSource && payload.role !== 'student') {
      const [row] = await this.dataSource.query<SessionRow[]>(
        `SELECT is_active AS "isActive", role, password_changed_at AS "passwordChangedAt" FROM users WHERE id = $1`,
        [payload.sub],
      );
      if (!staffSessionValid(payload, row)) {
        throw new UnauthorizedException('Sessiya bekor qilingan. Qayta tizimga kiring.');
      }
    }

    const allowed =
      this.reflector.getAllAndOverride<AppRole[] | undefined>(ROLES_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? ['superadmin'];

    if (!allowed.includes(payload.role)) {
      throw new ForbiddenException('Bu amal uçun huquqingiz yetarli emas.');
    }

    request.user = payload;
    if (this.filialScope && payload.role !== 'student') {
      const header = request.headers['x-filial'];
      request.filial = await this.filialScope.forRequest(payload, Array.isArray(header) ? header[0] : header);
    }
    return true;
  }
}
