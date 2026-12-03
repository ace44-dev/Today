import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';

type TelegramUser = { id?: number; first_name?: string; last_name?: string };

@Injectable()
export class TelegramTeacherAuthService {
  private readonly logger = new Logger(TelegramTeacherAuthService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly jwt: JwtService,
    private readonly dataSource: DataSource,
  ) {}

  async login(initData: string) {
    const botToken = this.config.get<string>('TELEGRAM_BOT_TOKEN');
    if (!botToken) throw new ServiceUnavailableException('Telegram bot sozlanmagan.');

    const telegramUserId = this.validateInitData(initData, botToken);
    const rows = await this.dataSource.query(`
      SELECT u.id, u.full_name AS "fullName", u.email, u.phone,
             f.name AS "filialName", s.name AS "schoolName"
      FROM teachers t
      JOIN users u ON u.id = t.user_id
      LEFT JOIN school_groups g ON g.teacher_id = t.id
      LEFT JOIN filials f ON f.id = g.filial_id
      LEFT JOIN schools s ON s.id = f.school_id
      WHERE t.telegram_user_id = $1 AND u.role = 'teacher' AND u.is_active = true
      ORDER BY g.id NULLS LAST
      LIMIT 1
    `, [telegramUserId]);

    const user = rows[0];
    if (!user) {
      return { linked: false, message: 'Botga telefon raqamingizni yuboring, keyin shu sahifani qayta oching.' };
    }

    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      email: user.email,
      role: 'teacher',
    });

    return {
      linked: true,
      accessToken,
      tokenType: 'Bearer',
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone ?? '',
        role: 'teacher',
        schoolName: user.schoolName ?? 'Roziy',
        filialName: user.filialName ?? 'Asosiy filial',
      },
    };
  }

  private validateInitData(initData: string, botToken: string): string {
    if (!initData || initData.length > 4096) {
      throw new UnauthorizedException('Telegram sessiyasi topilmadi. WebApp’ni bot ichidan oching.');
    }

    const params = new URLSearchParams(initData);
    const userValue = params.get('user');
    if (!userValue) {
      throw new UnauthorizedException('Telegram sessiya ma’lumotlari noto‘g‘ri.');
    }

    let telegramUser: TelegramUser;
    try {
      telegramUser = JSON.parse(userValue) as TelegramUser;
    } catch {
      throw new UnauthorizedException('Telegram foydalanuvchisi aniqlanmadi.');
    }
    if (!Number.isSafeInteger(telegramUser.id) || Number(telegramUser.id) <= 0) {
      throw new UnauthorizedException('Telegram foydalanuvchisi aniqlanmadi.');
    }
    return String(telegramUser.id);
  }
}
