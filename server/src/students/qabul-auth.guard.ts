import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';

type QabulRequest = Request & { user?: { role: string; sub: string } };

@Injectable()
export class QabulAuthGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<QabulRequest>();
    const token = request.headers.authorization?.replace(/^Bearer\s+/i, '');
    if (!token) throw new UnauthorizedException('Qabul uchun tizimga kiring.');

    try {
      const payload = await this.jwtService.verifyAsync<{ sub: string; role: string }>(token);
      if (payload.role !== 'admin' && payload.role !== 'qabul') {
        throw new UnauthorizedException();
      }
      request.user = payload;
      return true;
    } catch {
      throw new UnauthorizedException('Qabul sessiyasi tugagan. Qayta kiring.');
    }
  }
}
