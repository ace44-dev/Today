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
             (SELECT string_agg(DISTINCT f.name, ', ' ORDER BY f.name)
                FROM school_groups g JOIN filials f ON f.id = g.filial_id
               WHERE g.teacher_id = t.id) AS "filialName",
             (SELECT s.name
                FROM school_groups g JOIN filials f ON f.id = g.filial_id
                JOIN schools s ON s.id = f.school_id
               WHERE g.teacher_id = t.id ORDER BY g.id LIMIT 1) AS "schoolName"
      FROM teachers t
      JOIN users u ON u.id = t.user_id
      WHERE t.telegram_user_id = $1 AND u.role = 'teacher' AND u.is_active = true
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
