import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';

export interface StudentRequestUser {
  /** school_students.id */
  sub: number;
  email: string;
  role: 'student';
}

type StudentRequest = Request & { user?: StudentRequestUser };

@Injectable()
export class StudentAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<StudentRequest>();
    const token = request.headers.authorization?.replace(/^Bearer\s+/i, '');
    if (!token) throw new UnauthorizedException('O‘quvchi hisobi bilan tizimga kiring.');

    try {
      const payload = await this.jwt.verifyAsync<{ sub: number; email: string; role: string }>(token);
      if (payload.role !== 'student') throw new UnauthorizedException();
      request.user = { sub: payload.sub, email: payload.email, role: 'student' };
      return true;
    } catch {
      throw new UnauthorizedException('O‘quvchi sessiyasi yaroqsiz yoki tugagan.');
    }
  }
}
