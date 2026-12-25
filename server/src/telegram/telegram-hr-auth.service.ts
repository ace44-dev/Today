import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import { hrSessionSecret } from '../hr/hr-session.js';
import { verifyInitData } from './init-data.js';

const SESSION_SECONDS = 12 * 3600;

/** HR Mini App kirishi: Telegram imzosi → telefon orqali bog'langan xodim → sessiya. */
@Injectable()
export class TelegramHrAuthService {
  constructor(
    private readonly config: ConfigService,
    private readonly jwt: JwtService,
    private readonly dataSource: DataSource,
  ) {}

  async login(initData: string) {
    const botToken = this.config.get<string>('TELEGRAM_HR_BOT_TOKEN');
    if (!botToken) throw new ServiceUnavailableException('HR bot sozlanmagan.');

    const telegramUserId = verifyInitData(initData, botToken);
    const rows = await this.dataSource.query(
      `SELECT e.id, trim(concat_ws(' ', e.last_name, e.first_name)) AS "fullName", e.user_id AS "userId",
              f.name AS "filialName", p.name AS "positionName",
              u.email, u.role, u.is_active AS "userActive"
       FROM employees e
       LEFT JOIN filials f ON f.id = e.filial_id
       LEFT JOIN hr_positions p ON p.id = e.position_id
       LEFT JOIN users u ON u.id = e.user_id
       WHERE e.telegram_user_id = $1 AND e.status <> 'dismissed'`,
      [telegramUserId],
    );
    const employee = rows[0];
    if (!employee) {
      return { linked: false, message: 'Botga telefon raqamingizni yuboring, keyin şu sahifani qayta oçing.' };
    }

    const token = await this.jwt.signAsync(
      { sub: employee.id, kind: 'hr-employee' },
      { secret: hrSessionSecret(this.config), expiresIn: SESSION_SECONDS },
    );
    // Menejer va superadmin uchun oddiy foydalanuvchi sessiyasi ham beriladi: nazorat sahifalari mavjud API'dan foydalanadi.
    const isManager = employee.userActive && (employee.role === 'manager' || employee.role === 'superadmin');
    const manager = isManager
      ? {
          role: employee.role as string,
          accessToken: await this.jwt.signAsync({ sub: employee.userId, email: employee.email, role: employee.role }),
        }
      : null;
    // Murojaatlar xodimning tizim hisobi orqali yuradi: hisobi faol bo'lsa, shu hisob sessiyasi beriladi.
    const account = employee.userActive && employee.userId
      ? {
          userId: employee.userId as number,
          role: employee.role as string,
          accessToken: manager?.accessToken ?? await this.jwt.signAsync({ sub: employee.userId, email: employee.email, role: employee.role }),
        }
      : null;

    return {
      linked: true,
      token,
      employee: {
        id: employee.id,
        fullName: employee.fullName,
        positionName: employee.positionName ?? '',
        filialName: employee.filialName ?? '',
      },
      manager,
      account,
    };
  }
}
