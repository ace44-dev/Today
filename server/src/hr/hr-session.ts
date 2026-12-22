import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

/**
 * Xodim sessiyasi (Telegram Mini App). Oddiy foydalanuvchi JWT'sidan boshqa maxfiy kalit bilan imzolanadi,
 * shuning uchun `JwtAuthGuard` uni qabul qilmaydi va xodim ID'si foydalanuvchi ID'si bilan adashmaydi.
 */
export const HR_SESSION_TTL = '12h';

export function hrSessionSecret(config: ConfigService): string {
  return `${config.getOrThrow<string>('JWT_SECRET')}:hr-employee`;
}

export type HrSessionRequest = { headers: Record<string, string | string[] | undefined>; hrEmployeeId?: number };

@Injectable()
export class HrMeGuard implements CanActivate {
  constructor(private readonly jwt: JwtService, private readonly config: ConfigService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<HrSessionRequest>();
    const header = String(request.headers.authorization ?? '');
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) throw new UnauthorizedException('Sessiya topilmadi. Ilovani bot içidan qayta oçing.');
    try {
      const payload = await this.jwt.verifyAsync<{ sub: number; kind?: string }>(token, { secret: hrSessionSecret(this.config) });
      if (payload.kind !== 'hr-employee' || !Number.isInteger(payload.sub)) throw new Error('kind');
      request.hrEmployeeId = payload.sub;
      return true;
    } catch {
      throw new UnauthorizedException('Sessiya eskirgan. Ilovani qayta oçing.');
    }
  }
}
