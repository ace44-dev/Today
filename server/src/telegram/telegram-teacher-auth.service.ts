import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import { verifyInitData } from './init-data.js';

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

    const telegramUserId = verifyInitData(initData, botToken);
    const rows = await this.dataSource.query(`
      SELECT u.id, u.full_name AS "fullName", u.email, u.phone,
             COALESCE(f.name, uf.name) AS "filialName", s.name AS "schoolName"
      FROM teachers t
      JOIN users u ON u.id = t.user_id
      LEFT JOIN filials uf ON uf.id = u.filial_id
      LEFT JOIN school_groups g ON g.teacher_id = t.id
      LEFT JOIN filials f ON f.id = g.filial_id
      LEFT JOIN schools s ON s.id = COALESCE(f.school_id, uf.school_id)
      WHERE t.telegram_user_id = $1 AND u.role = 'teacher' AND u.is_active = true
      ORDER BY g.id NULLS LAST
      LIMIT 1
    `, [telegramUserId]);

    const user = rows[0];
    if (!user) {
      return { linked: false, message: 'Botga telefon raqamingizni yuboring, keyin şu sahifani qayta oçing.' };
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
        filialName: user.filialName ?? '',
      },
    };
  }
}
