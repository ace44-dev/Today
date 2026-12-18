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
import { ROLES_KEY, type AppRole } from '../roles.js';
import type { FilialScope } from '../../filials/filial-scope.js';
import { FilialScopeService } from '../../filials/filial-scope.service.js';

export interface JwtPayload {
  sub: number;
  email: string;
  role: AppRole;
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
