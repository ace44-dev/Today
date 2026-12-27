import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';

import { User } from './entities/user.entity.js';
import { LoginDto } from './dto/login.dto.js';
import { PairTabletDto } from './dto/pair-tablet.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { LOGIN_ROLES } from './roles.js';
import { returnedRows } from '../common/returned-rows.js';

/**
 * Ketma-ket xato urinishlar: 1–4 — blok yo'q; 5 — 1 daqiqa; 6 — 5 daqiqa; 7 — 15 daqiqa; 8 va undan keyin har safar 1 soat.
 * To'g'ri kirishda (yoki administrator qulfni ochganda) hisoblagich nolga tushadi.
 * Qo'shimcha himoya — IP/email bo'yicha daqiqasiga 8 ta urinish cheklovi (login limiter).
 */
const MAX_FAILED_LOGINS = 5;
const LOCK_STEPS_SECONDS = [60, 5 * 60, 15 * 60, 60 * 60];

/** Blok qolgan vaqtini foydalanuvchiga tushunarli ko'rsatadi ("3 daqiqa", "59 soniya"). */
function formatWait(seconds: number): string {
  if (seconds >= 3600) return `${Math.ceil(seconds / 3600)} soat`;
  if (seconds >= 60) return `${Math.ceil(seconds / 60)} daqiqa`;
  return `${seconds} soniya`;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    private readonly jwtService: JwtService,
  ) {}

  async changePassword(userId: number, dto: ChangePasswordDto) {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Foydalanuvçi topilmadi.');
    }
    const matches = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!matches) {
      throw new BadRequestException('Joriy parol notöğri.');
    }
    user.passwordHash = await bcrypt.hash(dto.newPassword, 12);
    user.passwordChangedAt = new Date();
    await this.userRepository.save(user);
    // Eski tokenlar endi bekor (guard password_changed_at ni tekshiradi), shuning uchun yangisini beramiz.
    const { accessToken } = await this.buildSession(user);
    return { message: 'Parol almaştirildi.', accessToken };
  }

  /**
   * Telefon raqam bo'yicha faqat o'qituvchi topiladi: raqamning oxirgi 9 raqami solishtiriladi
   * (+998 prefiksi va bo'shliqlar farq qilmaydi). Bir nechta hisobda bir xil raqam bo'lsa —
   * kim ekani noaniq, shuning uchun kirish rad etiladi.
   */
  private async findTeacherByPhone(phone: string): Promise<User | null> {
    const lastNine = phone.replace(/\D/g, '').slice(-9);
    if (lastNine.length < 9) return null;
    const matches = await this.userRepository
      .createQueryBuilder('u')
      .where('u.role = :role', { role: 'teacher' })
      .andWhere('u.is_active = true')
      .andWhere("right(regexp_replace(u.phone, '[^0-9]', '', 'g'), 9) = :lastNine", { lastNine })
      .limit(2)
      .getMany();
    return matches.length === 1 ? matches[0] : null;
  }

  async login(dto: LoginDto) {
    const byPhone = Boolean(dto.phone?.trim());
    const wrongCredentials = byPhone
      ? 'Telefon raqam yoki parol notöğri.'
      : 'Email yoki parol notöğri.';

    const user = byPhone
      ? await this.findTeacherByPhone(dto.phone as string)
      : await this.userRepository.findOne({
          where: { email: (dto.email ?? '').trim().toLowerCase() },
        });

    if (
      !user ||
      !user.isActive ||
      !(LOGIN_ROLES as readonly string[]).includes(user.role)
    ) {
      throw new UnauthorizedException(wrongCredentials);
    }

    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      const seconds = Math.max(1, Math.ceil((user.lockedUntil.getTime() - Date.now()) / 1000));
      // Blok davomidagi urinishlar parolni tekshirmaydi va blokni uzaytirmaydi; klient `retryAfterSeconds` bilan taymer ko'rsatadi.
      throw new UnauthorizedException({
        message: `Köp marta xato uriniş. Hisob vaqtinça bloklangan, ${formatWait(seconds)}dan söng qayta urinib köring.`,
        retryAfterSeconds: seconds,
      });
    }

    const passwordMatches = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );

    if (!passwordMatches) {
      user.failedLogins += 1;
      if (user.failedLogins >= MAX_FAILED_LOGINS) {
        const step = Math.min(user.failedLogins - MAX_FAILED_LOGINS, LOCK_STEPS_SECONDS.length - 1);
        user.lockedUntil = new Date(Date.now() + LOCK_STEPS_SECONDS[step] * 1000);
      }
      await this.userRepository.save(user);
      if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
        throw new UnauthorizedException({
          message: wrongCredentials,
          retryAfterSeconds: Math.max(1, Math.ceil((user.lockedUntil.getTime() - Date.now()) / 1000)),
        });
      }
      throw new UnauthorizedException(wrongCredentials);
    }

    user.failedLogins = 0;
    user.lockedUntil = null;
    user.lastLoginAt = new Date();
    await this.userRepository.save(user);

    return this.buildSession(user);
  }

  /**
   * Planshetni bir martalik kod bilan ulash. Kod faqat imtihonchi/superadmin tomonidan yaratiladi, 10 daqiqa
   * amal qiladi va bir marta ishlaydi; qurilma shu filialning planshet hisobiga kiradi (parol yozilmaydi).
   */
  async pairTablet(dto: PairTabletDto) {
    const code = dto.code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const invalid = new UnauthorizedException('Kod notöğri yoki muddati ötgan. Imtihonchidan yangi kod sörang.');
    if (code.length < 8) throw invalid;
    const claimed = await this.userRepository.manager.query(
      `UPDATE tablet_pair_codes SET used_at = now()
       WHERE code = $1 AND used_at IS NULL AND expires_at > now()
       RETURNING filial_id AS "filialId"`,
      [code],
    );
    const filialId = returnedRows<{ filialId: number }>(claimed)[0]?.filialId;
    if (typeof filialId !== 'number') throw invalid;
    const user = await this.userRepository.findOne({ where: { role: 'tablet', filialId, isActive: true }, order: { id: 'ASC' } });
    if (!user) throw new UnauthorizedException('Bu filialda planşet hisobi yöq. Administrator «tablet» rolida hisob yaratişi kerak.');
    user.lastLoginAt = new Date();
    await this.userRepository.save(user);
    return this.buildSession(user);
  }

  /** Yoshulli kira oladigan xodimlar ro'yxati (o'zi va planshetlardan tashqari). */
  async impersonationTargets() {
    return this.userRepository.query(
      `SELECT u.id, u.full_name AS "fullName", u.role, u.position, f.name AS "filialName"
         FROM users u LEFT JOIN filials f ON f.id = u.filial_id
        WHERE u.is_active AND u.role = ANY($1::text[]) AND u.role NOT IN ('superadmin', 'tablet')
        ORDER BY u.role, f.name NULLS FIRST, u.full_name`,
      [[...LOGIN_ROLES]],
    );
  }

  /**
   * Yoshulli parolsiz boshqa xodim paneliga kiradi: token shu xodim nomidan, lekin `imp` da Yoshulli id si
   * turadi va 2 soatda tugaydi. Har kirish jurnalga yoziladi.
   */
  async impersonate(superadminId: number, userId: number) {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user || !user.isActive || !(LOGIN_ROLES as readonly string[]).includes(user.role)) throw new NotFoundException('Xodim topilmadi yoki faol emas.');
    if (user.role === 'superadmin' || user.role === 'tablet') throw new BadRequestException('Bu hisob paneliga kirib bölmaydi.');
    await this.userRepository.query(`INSERT INTO impersonation_log (superadmin_id, user_id) VALUES ($1, $2)`, [superadminId, user.id]);
    return this.buildSession(user, { imp: superadminId, expiresIn: '2h' });
  }

  private async buildSession(user: User, extra?: { imp: number; expiresIn: '2h' }) {
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      ...(extra ? { imp: extra.imp } : {}),
    };

    const accessToken = extra
      ? await this.jwtService.signAsync(payload, { expiresIn: extra.expiresIn })
      : await this.jwtService.signAsync(payload);
    // Profilda (veb va Telegram) filial nomi ko'rinishi uchun.
    // Profilda ko'rsatish uchun; topilmasa kirishga xalaqit bermaydi.
    const filialName = await this.filialNameOf(user.filialId);

    return {
      message: 'Tizimga muvaffaqiyatli kirildi.',
      accessToken,
      tokenType: 'Bearer',
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        position: user.position,
        branchName: user.branchName,
        filialId: user.filialId,
        filialName,
        subject: user.subject,
        avatarUrl: user.avatarUrl,
      },
    };
  }

  private async filialNameOf(filialId: number | null | undefined): Promise<string | null> {
    if (!filialId) return null;
    try {
      const rows = (await this.userRepository.query(`SELECT name FROM filials WHERE id = $1`, [filialId])) as { name: string }[];
      return rows[0]?.name ?? null;
    } catch {
      return null;
    }
  }
}
