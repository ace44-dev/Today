import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';

import { User } from './entities/user.entity.js';
import { LoginDto } from './dto/login.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { LOGIN_ROLES } from './roles.js';

/** Ketma-ket shuncha xato paroldan keyin akkaunt vaqtincha bloklanadi. */
const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;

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
      throw new UnauthorizedException('Foydalanuvchi topilmadi.');
    }
    const matches = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!matches) {
      throw new BadRequestException('Joriy parol noto‘g‘ri.');
    }
    user.passwordHash = await bcrypt.hash(dto.newPassword, 12);
    user.passwordChangedAt = new Date();
    await this.userRepository.save(user);
    return { message: 'Parol almashtirildi.' };
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();

    const user = await this.userRepository.findOne({
      where: { email },
    });

    if (
      !user ||
      !user.isActive ||
      !(LOGIN_ROLES as readonly string[]).includes(user.role)
    ) {
      throw new UnauthorizedException(
        'Email yoki parol noto‘g‘ri.',
      );
    }

    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      throw new UnauthorizedException(
        `Ko‘p marta xato urinish. Hisob vaqtincha bloklangan, ${LOCK_MINUTES} daqiqadan so‘ng qayta urinib ko‘ring yoki administratorga murojaat qiling.`,
      );
    }

    const passwordMatches = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );

    if (!passwordMatches) {
      user.failedLogins += 1;
      if (user.failedLogins >= MAX_FAILED_LOGINS) {
        user.lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60_000);
        user.failedLogins = 0;
      }
      await this.userRepository.save(user);
      throw new UnauthorizedException(
        'Email yoki parol noto‘g‘ri.',
      );
    }

    user.failedLogins = 0;
    user.lockedUntil = null;
    user.lastLoginAt = new Date();
    await this.userRepository.save(user);

    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };

    const accessToken = await this.jwtService.signAsync(payload);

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
        subject: user.subject,
        avatarUrl: user.avatarUrl,
      },
    };
  }
}
