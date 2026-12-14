import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { DataSource, In, QueryFailedError, Repository } from 'typeorm';
import { User } from '../auth/entities/user.entity.js';
import { STAFF_ROLES } from '../auth/roles.js';
import { likeTerm, toPaged, type PageParams } from '../common/pagination.js';
import { UploadsService } from '../uploads/uploads.service.js';
import { CreateUserDto, UpdateUserDto } from './dto/user.dto.js';
import { generatePassword } from './password.js';

function publicUser(user: User) {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    monthlySalary: user.monthlySalary,
    isActive: user.isActive,
    position: user.position,
    branchName: user.branchName,
    subject: user.subject,
    avatarUrl: user.avatarUrl,
    lastLoginAt: user.lastLoginAt,
    lockedUntil: user.lockedUntil && user.lockedUntil.getTime() > Date.now() ? user.lockedUntil : null,
    passwordChangedAt: user.passwordChangedAt,
    createdAt: user.createdAt,
  };
}

type ProfileInput = {
  position?: string;
  branchName?: string;
  subject?: string;
  avatarUrl?: string;
};

/** Rolga xos maydonlar: faqat o'z roliga tegishli bo'lsa qabul qilinadi, boshqa rolga o'tganda tozalanadi. */
function applyProfile(user: User, input: ProfileInput, roleChanged: boolean) {
  const text = (value: string) => value.trim() || null;
  const reject = (field: string) => {
    throw new BadRequestException(`${field} bu rol uchun kiritilmaydi.`);
  };
  if (roleChanged) {
    if (user.role !== 'branch') user.branchName = null;
    if (user.role !== 'teacher') user.subject = null;
  }
  if (input.position !== undefined) user.position = text(input.position);
  if (input.branchName !== undefined) {
    if (user.role !== 'branch' && text(input.branchName)) reject('Filial nomi');
    user.branchName = text(input.branchName);
  }
  if (input.avatarUrl !== undefined) user.avatarUrl = text(input.avatarUrl);
  if (input.subject !== undefined) {
    if (user.role !== 'teacher' && text(input.subject)) reject('Fan');
    user.subject = text(input.subject);
  }
}

function conflictMessage(error: unknown): string | null {
  if (!(error instanceof QueryFailedError)) return null;
  const driver = (error as QueryFailedError & { driverError?: { code?: string } }).driverError;
  if (driver?.code !== '23505') return null;
  return 'Bu email bilan foydalanuvchi mavjud.';
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly uploads: UploadsService,
  ) {}

  async list(filters: { q?: string; role?: string; active?: boolean; paging?: PageParams | null } = {}) {
    const query = this.users
      .createQueryBuilder('u')
      .where('u.role IN (:...roles)', {
        roles: filters.role && (STAFF_ROLES as readonly string[]).includes(filters.role)
          ? [filters.role]
          : [...STAFF_ROLES],
      })
      .orderBy('u.createdAt', 'DESC')
      .addOrderBy('u.id', 'DESC');
    if (filters.active !== undefined) query.andWhere('u.isActive = :active', { active: filters.active });
    const term = likeTerm(filters.q);
    if (term) {
      query.andWhere(
        "(lower(u.fullName) LIKE :term OR lower(u.email) LIKE :term OR u.phone LIKE :term)",
        { term },
      );
    }
    if (!filters.paging) return (await query.getMany()).map(publicUser);
    const [users, total] = await query
      .skip(filters.paging.offset)
      .take(filters.paging.pageSize)
      .getManyAndCount();
    return toPaged(users.map(publicUser), total, filters.paging);
  }

  async create(dto: CreateUserDto) {
    const generated = dto.password ? null : generatePassword();
    const plain = dto.password ?? generated!;
    const user = this.users.create({
      monthlySalary: dto.monthlySalary ?? null,
      fullName: dto.fullName.trim(),
      email: dto.email,
      phone: dto.phone?.trim() || null,
      passwordHash: await bcrypt.hash(plain, 12),
      role: dto.role,
      isActive: true,
      passwordChangedAt: new Date(),
    });
    applyProfile(user, dto, false);
    if (dto.role === 'branch' && !user.branchName) {
      throw new BadRequestException('Filial xodimi uchun filial nomi kiritilishi shart.');
    }

    try {
      return await this.dataSource.transaction(async (manager) => {
        const saved = await manager.save(User, user);
        if (dto.role === 'teacher') {
          await manager.query(
            `INSERT INTO teachers (user_id) VALUES ($1)
             ON CONFLICT (user_id) DO NOTHING`,
            [saved.id],
          );
        }
        return generated ? { ...publicUser(saved), generatedPassword: generated } : publicUser(saved);
      });
    } catch (error) {
      const message = conflictMessage(error);
      if (message) throw new ConflictException(message);
      throw error;
    }
  }

  /** Yangi vaqtinchalik parol yaratadi (eskisi ishlamaydi, qulf ochiladi). Parol javobda faqat bir marta ko'rsatiladi. */
  async resetPassword(id: number) {
    const user = await this.users.findOneBy({ id });
    if (!user || !(STAFF_ROLES as readonly string[]).includes(user.role)) throw new NotFoundException('Xodim topilmadi.');
    const password = generatePassword();
    user.passwordHash = await bcrypt.hash(password, 12);
    user.passwordChangedAt = new Date();
    user.failedLogins = 0;
    user.lockedUntil = null;
    await this.users.save(user);
    return { id: user.id, email: user.email, password };
  }

  async update(id: number, dto: UpdateUserDto, actorId: number) {
    const user = await this.users.findOneBy({ id });
    if (!user) throw new NotFoundException('Foydalanuvchi topilmadi.');

    if (id === actorId && (dto.isActive === false || (dto.role && dto.role !== 'superadmin'))) {
      throw new BadRequestException(
        'O‘zingizning rolingizni o‘zgartirib yoki hisobingizni o‘chirib bo‘lmaydi.',
      );
    }

    const previousRole = user.role;
    const previousAvatar = user.avatarUrl;
    // Filial xodimida filial nomi bo'lishi shart: rol almashtirish yon ta'sirlaridan oldin tekshiriladi.
    const nextRole = dto.role ?? user.role;
    const nextBranch = dto.branchName !== undefined ? dto.branchName.trim() : nextRole === previousRole ? (user.branchName ?? '') : '';
    if (nextRole === 'branch' && !nextBranch) {
      throw new BadRequestException('Filial xodimi uchun filial nomi kiritilishi shart.');
    }
    if (dto.fullName !== undefined) user.fullName = dto.fullName.trim();
    if (dto.phone !== undefined) user.phone = dto.phone.trim() || null;
    if (dto.role !== undefined && dto.role !== user.role) {
      if (dto.role === 'teacher') {
        await this.dataSource.query(
          `INSERT INTO teachers (user_id) VALUES ($1)
           ON CONFLICT (user_id) DO NOTHING`,
          [user.id],
        );
      } else if (user.role === 'teacher') {
        const [teacher] = await this.dataSource.query(
          `SELECT id FROM teachers WHERE user_id = $1`,
          [user.id],
        );
        if (teacher) {
          const [assignment] = await this.dataSource.query(
            `SELECT EXISTS (SELECT 1 FROM school_groups WHERE teacher_id = $1) AS assigned`,
            [teacher.id],
          );
          if (assignment?.assigned) {
            throw new BadRequestException(
              'Bu o‘qituvchiga guruh biriktirilgan. Avval guruhni boshqa o‘qituvchiga o‘tkazing.',
            );
          }
          await this.dataSource.query(`DELETE FROM teachers WHERE id = $1`, [teacher.id]);
        }
      }
      user.role = dto.role;
    }
    applyProfile(user, dto, dto.role !== undefined && dto.role !== previousRole);
    if (dto.isActive !== undefined) user.isActive = dto.isActive;
    if (dto.monthlySalary !== undefined) user.monthlySalary = dto.monthlySalary;
    if (dto.password) {
      user.passwordHash = await bcrypt.hash(dto.password, 12);
      user.passwordChangedAt = new Date();
      dto.unlock = true;
    }
    if (dto.unlock) {
      user.failedLogins = 0;
      user.lockedUntil = null;
    }

    try {
      const saved = await this.users.save(user);
      if (previousAvatar !== saved.avatarUrl) await this.uploads.remove(previousAvatar);
      return publicUser(saved);
    } catch (error) {
      const message = conflictMessage(error);
      if (message) throw new ConflictException(message);
      throw error;
    }
  }

  /** Xodim o'z profil rasmini almashtiradi (bo'sh qator — olib tashlaydi). */
  async setAvatar(userId: number, avatarUrl: string) {
    const user = await this.users.findOneBy({ id: userId });
    if (!user) throw new NotFoundException('Foydalanuvchi topilmadi.');
    const previous = user.avatarUrl;
    user.avatarUrl = avatarUrl.trim() || null;
    const saved = await this.users.save(user);
    if (previous !== saved.avatarUrl) await this.uploads.remove(previous);
    return { avatarUrl: saved.avatarUrl };
  }
}
