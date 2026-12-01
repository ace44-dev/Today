import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';

type TeacherRequest = Request & { user?: { sub: number; email: string; role: 'teacher' } };

@Injectable()
export class TeacherAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<TeacherRequest>();
    const token = request.headers.authorization?.replace(/^Bearer\s+/i, '');
    if (!token) throw new UnauthorizedException('O‘qituvchi hisobi bilan tizimga kiring.');

    try {
      const payload = await this.jwt.verifyAsync<{ sub: number; email: string; role: string }>(token);
      if (payload.role !== 'teacher') throw new UnauthorizedException();
      request.user = { sub: payload.sub, email: payload.email, role: 'teacher' };
      return true;
    } catch {
      throw new UnauthorizedException('O‘qituvchi sessiyasi yaroqsiz yoki tugagan.');
    }
  }
}
