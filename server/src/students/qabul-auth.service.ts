import { createHash, timingSafeEqual } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { QabulLoginDto } from './dto/qabul-login.dto.js';

function matches(left: string, right: string) {
  return timingSafeEqual(
    createHash('sha256').update(left).digest(),
    createHash('sha256').update(right).digest(),
  );
}

@Injectable()
export class QabulAuthService {
  constructor(
    private readonly config: ConfigService,
    private readonly jwt: JwtService,
  ) {}

  async login(dto: QabulLoginDto) {
    const username = this.config.get<string>('QABUL_USERNAME');
    const password = this.config.get<string>('QABUL_PASSWORD');
    if (
      !username ||
      !password ||
      !matches(dto.username.trim().toLowerCase(), username.toLowerCase()) ||
      !matches(dto.password, password)
    ) {
      throw new UnauthorizedException('Login yoki parol noto‘g‘ri.');
    }

    return {
      accessToken: await this.jwt.signAsync({ sub: 'qabul-staff', role: 'qabul' }),
      tokenType: 'Bearer' as const,
    };
  }
}
