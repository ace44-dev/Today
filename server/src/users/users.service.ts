import { reassignGroupsOf, rebalanceGroupOwners } from '../groups/group-owner.js';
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
import { generateNamedPassword } from './password.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { FilialScopeService } from '../filials/filial-scope.service.js';
import { isCentralRole, isMultiFilialRole, isOptionalFilialRole } from '../filials/filial-scope.js';

type FilialInfo = { filialName: string | null; filialIds: number[] };

function publicUser(user: User, extra: FilialInfo = { filialName: null, filialIds: [] }) {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    monthlySalary: user.monthlySalary,
    isActive: user.isActive,
    position: user.position,
    filialId: user.filialId,
    filialName: extra.filialName,
    filialIds: extra.filialIds,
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
  subject?: string;
  avatarUrl?: string;
};

/** Rolga xos maydonlar: faqat o'z roliga tegishli bo'lsa qabul qilinadi, boshqa rolga o'tganda tozalanadi. */
function applyProfile(user: User, input: ProfileInput, roleChanged: boolean) {
  const text = (value: string) => value.trim() || null;
  const reject = (field: string) => {
    throw new BadRequestException(`${field} bu rol uçun kiritilmaydi.`);
  };
  if (roleChanged) {
    if (user.role !== 'teacher') user.subject = null;
  }
  if (input.position !== undefined) user.position = text(input.position);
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
  return 'Bu email bilan foydalanuvçi mavjud.';
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly uploads: UploadsService,
    private readonly scope: FilialScopeService,
  ) {}

  async list(filters: { q?: string; role?: string; exclude?: string[]; active?: boolean; filialId?: number; scope?: FilialScope; paging?: PageParams | null } = {}) {
    // `exclude`: ro'yxatga kirmaydigan rollar (masalan Oyliklar sahifasida superadmin va o'qituvchilar).
    const base = filters.role && (STAFF_ROLES as readonly string[]).includes(filters.role) ? [filters.role] : [...STAFF_ROLES];
    const roles = base.filter((r) => !(filters.exclude ?? []).includes(r));
    const query = this.users
      .createQueryBuilder('u')
      .where('u.role IN (:...roles)', { roles: roles.length ? roles : ['__none__'] })
      // Faol xodimlar oldin, o'chirilganlar oxirida; har guruh ichida yangisi tepada.
      .orderBy('u.isActive', 'DESC')
      .addOrderBy('u.createdAt', 'DESC')
      .addOrderBy('u.id', 'DESC');
    if (filters.active !== undefined) query.andWhere('u.isActive = :active', { active: filters.active });
    if (filters.filialId) {
      query.andWhere(
        '(u.filialId = :filialId OR u.id IN (SELECT uf.user_id FROM user_filials uf WHERE uf.filial_id = :filialId))',
        { filialId: filters.filialId },
      );
    }
    // Yon paneldan bitta filial tanlangan bo'lsa, ro'yxat faqat shu filial xodimlari (markaziy rollar "Barchasi"da ko'rinadi).
    if (filters.scope && !filters.scope.all) {
      query.andWhere(
        '(u.filialId IN (:...scopeIds) OR u.id IN (SELECT uf.user_id FROM user_filials uf WHERE uf.filial_id IN (:...scopeIds)))',
        { scopeIds: filters.scope.ids },
      );
    }
    const term = likeTerm(filters.q);
    if (term) {
      query.andWhere(
        "(tt_fold(u.fullName) LIKE :term OR tt_fold(u.email) LIKE :term OR u.phone LIKE :term)",
        { term },
      );
    }
    if (!filters.paging) return this.present(await query.getMany());
    const [users, total] = await query
      .skip(filters.paging.offset)
      .take(filters.paging.pageSize)
      .getManyAndCount();
    return toPaged(await this.present(users), total, filters.paging);
  }

  async create(dto: CreateUserDto) {
    const generated = dto.password ? null : generateNamedPassword(dto.fullName);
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
    const placement = await this.resolveFilials(dto.role, dto, null);
    user.filialId = placement.filialId;
    user.branchName = placement.branchName;

    try {
      return await this.dataSource.transaction(async (manager) => {
        const saved = await manager.save(User, user);
        await this.saveFilialIds(manager, saved.id, placement.filialIds);
        if (dto.role === 'teacher') {
          await manager.query(
            `INSERT INTO teachers (user_id) VALUES ($1)
             ON CONFLICT (user_id) DO NOTHING`,
            [saved.id],
          );
        }
        // Filialga yangi menejer/moliyachi qo'shildi: guruhlar teng bo'linadi.
        if (saved.isActive) await rebalanceGroupOwners(manager, saved.role, saved.filialId);
        const shown = publicUser(saved, { filialName: placement.filialName, filialIds: placement.filialIds });
        return generated ? { ...shown, generatedPassword: generated } : shown;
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
    const password = generateNamedPassword(user.fullName);
    user.passwordHash = await bcrypt.hash(password, 12);
    user.passwordChangedAt = new Date();
    user.failedLogins = 0;
    user.lockedUntil = null;
    await this.users.save(user);
    return { id: user.id, email: user.email, password };
  }

  async update(id: number, dto: UpdateUserDto, actorId: number) {
    const user = await this.users.findOneBy({ id });
    if (!user) throw new NotFoundException('Foydalanuvçi topilmadi.');

    if (id === actorId && (dto.isActive === false || (dto.role && dto.role !== 'superadmin'))) {
      throw new BadRequestException(
        'Özingizning rolingizni özgartirib yoki hisobingizni öçirib bölmaydi.',
      );
    }

    const previousRole = user.role;
    const previousFilialId = user.filialId;
    const previousActive = user.isActive;
    const previousAvatar = user.avatarUrl;
    // Filial: rol almashtirish yon ta'sirlaridan oldin tekshiriladi (markaziy bo'lmagan rolda filial şart).
    const nextRole = dto.role ?? user.role;
    const current = { filialId: user.filialId, filialIds: await this.filialIdsOf(user.id) };
    const placement = await this.resolveFilials(nextRole, dto, current);
    // Filial almashsa, o'qituvchining guruhlari eski filialda qolib, ma'lumot aralashib ketmasligi uchun avval guruhlarni o'tkazish kerak.
    if (previousRole === 'teacher' && nextRole === 'teacher' && placement.filialId !== user.filialId) {
      const [assignment] = await this.dataSource.query(
        `SELECT EXISTS (SELECT 1 FROM school_groups g JOIN teachers t ON t.id = g.teacher_id WHERE t.user_id = $1) AS assigned`,
        [user.id],
      );
      if (assignment?.assigned) {
        throw new BadRequestException('Bu öqituvçiga guruh biriktirilgan. Filialini özgartirişdan oldin guruhni boşqa öqituvçiga ötkazing.');
      }
    }
    if (dto.fullName !== undefined) user.fullName = dto.fullName.trim();
    if (dto.email !== undefined) user.email = dto.email.trim().toLowerCase();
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
              'Bu öqituvçiga guruh biriktirilgan. Avval guruhni boşqa öqituvçiga ötkazing.',
            );
          }
          await this.dataSource.query(`DELETE FROM teachers WHERE id = $1`, [teacher.id]);
        }
      }
      user.role = dto.role;
    }
    applyProfile(user, dto, dto.role !== undefined && dto.role !== previousRole);
    user.filialId = placement.filialId;
    user.branchName = placement.branchName;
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
      const saved = await this.dataSource.transaction(async (manager) => {
        const row = await manager.save(User, user);
        await this.saveFilialIds(manager, row.id, placement.filialIds);
        // Oylik bitta manbada: Oyliklar sahifasida qo'yilgan oylik xodim kartasiga ham yoziladi (HR oylik hisobi shundan oladi).
        if (dto.monthlySalary !== undefined) {
          await manager.query(`UPDATE employees SET pay_type = 'monthly', pay_amount = $1, updated_at = now() WHERE user_id = $2`, [dto.monthlySalary ?? 0, row.id]);
        }
        // Menejer/moliyachi ketsa (o'chirilsa, roli yoki filiali o'zgarsa) guruhlari filialdagi birinchi faol xodimga o'tadi.
        const left = !row.isActive || row.role !== previousRole || row.filialId !== previousFilialId;
        if (left) await reassignGroupsOf(manager, row.id, previousRole);
        // Menejer/moliyachi filialga qo'shilsa (yangi rol, filial yoki qayta faollashtirilsa) guruhlar teng qayta bo'linadi.
        if (row.isActive && (row.role !== previousRole || row.filialId !== previousFilialId || !previousActive)) await rebalanceGroupOwners(manager, row.role, row.filialId);
        return row;
      });
      this.scope.invalidate(saved.id);
      if (previousAvatar !== saved.avatarUrl) await this.uploads.remove(previousAvatar);
      return publicUser(saved, { filialName: placement.filialName, filialIds: placement.filialIds });
    } catch (error) {
      const message = conflictMessage(error);
      if (message) throw new ConflictException(message);
      throw error;
    }
  }

  /** Ro'yxat uchun filial nomlari va yuristning filiallarini qo'shadi (bitta so'rovda). */
  private async present(users: User[]) {
    if (!users.length) return [];
    const filials: { id: number; name: string }[] = await this.dataSource.query(`SELECT id, name FROM filials`);
    const names = new Map(filials.map((row) => [Number(row.id), row.name]));
    const links: { user_id: number; filial_id: number }[] = await this.dataSource.query(
      `SELECT user_id, filial_id FROM user_filials WHERE user_id = ANY($1::int[]) ORDER BY filial_id`,
      [users.map((user) => user.id)],
    );
    return users.map((user) => {
      const own = links.filter((link) => link.user_id === user.id).map((link) => Number(link.filial_id));
      const ids = isMultiFilialRole(user.role) ? own : user.filialId ? [user.filialId] : [];
      return publicUser(user, { filialName: ids.map((id) => names.get(id)).filter(Boolean).join(', ') || null, filialIds: ids });
    });
  }

  private async filialIdsOf(userId: number): Promise<number[]> {
    const rows: { filial_id: number }[] = await this.dataSource.query(
      `SELECT filial_id FROM user_filials WHERE user_id = $1 ORDER BY filial_id`,
      [userId],
    );
    return rows.map((row) => Number(row.filial_id));
  }

  /** Yuristning filiallar jadvalini yangilaydi (boshqa rolda jadval bo'sh qoladi). */
  private async saveFilialIds(manager: { query: (sql: string, params?: unknown[]) => Promise<unknown> }, userId: number, ids: number[]) {
    await manager.query(`DELETE FROM user_filials WHERE user_id = $1`, [userId]);
    for (const id of ids) {
      await manager.query(`INSERT INTO user_filials (user_id, filial_id) VALUES ($1, $2)`, [userId, id]);
    }
  }

  /**
   * Rolga qarab filialni tekshiradi: markaziy rolda filial yo'q; yuristda bir nechta; qolganlarda aynan bitta.
   * `branch` (kitob buyurtmachisi) uchun kitob bo'limi kutadigan filial nomi ("Urganch filiali") shu yerdan hosil bo'ladi.
   */
  private async resolveFilials(
    role: string,
    input: { filialId?: number | null; filialIds?: number[] },
    current: { filialId: number | null; filialIds: number[] } | null,
  ): Promise<{ filialId: number | null; filialIds: number[]; filialName: string | null; branchName: string | null }> {
    if (isOptionalFilialRole(role)) {
      // Filial ixtiyoriy: berilsa bitta filial, `null` yoki 0 — markaziy, umuman berilmasa joriysi qoladi.
      const raw = input.filialId === undefined ? current?.filialId ?? null : input.filialId || null;
      if (!raw) return { filialId: null, filialIds: [], filialName: null, branchName: null };
      const [found] = await this.dataSource.query(`SELECT id, name FROM filials WHERE id = $1 AND is_active`, [raw]);
      if (!found) throw new BadRequestException('Tanlangan filial topilmadi yoki faol emas.');
      return { filialId: found.id, filialIds: [found.id], filialName: found.name, branchName: null };
    }
    if (isCentralRole(role)) {
      if (input.filialId || input.filialIds?.length) {
        throw new BadRequestException('Bu rol markaziy: filialga biriktirilmaydi.');
      }
      return { filialId: null, filialIds: [], filialName: null, branchName: null };
    }
    let ids: number[];
    if (isMultiFilialRole(role)) {
      ids = input.filialIds ?? (input.filialId ? [input.filialId] : (current?.filialIds.length ? current.filialIds : current?.filialId ? [current.filialId] : []));
    } else {
      const single = input.filialId ?? (input.filialIds?.length === 1 ? input.filialIds[0] : undefined) ?? current?.filialId ?? (current?.filialIds.length === 1 ? current.filialIds[0] : undefined);
      if (input.filialIds && input.filialIds.length > 1) throw new BadRequestException('Bu rol faqat bitta filialda ishlaydi.');
      ids = single ? [single] : [];
    }
    ids = [...new Set(ids)];
    if (!ids.length) throw new BadRequestException('Filialni tanlang: bu rol filialga biriktirilişi şart.');
    const found: { id: number; name: string }[] = await this.dataSource.query(
      `SELECT id, name FROM filials WHERE id = ANY($1::int[]) AND is_active ORDER BY id`,
      [ids],
    );
    if (found.length !== ids.length) throw new BadRequestException('Tanlangan filial topilmadi yoki faol emas.');
    const filialName = found.map((row) => row.name).join(', ');
    return {
      filialId: isMultiFilialRole(role) ? null : ids[0],
      filialIds: ids.sort((a, b) => a - b),
      filialName,
      branchName: role === 'branch' ? `${found[0].name} filiali` : null,
    };
  }

  /**
   * O'z oyligi: belgilangan oylik (xodim kartasi yoki hisob), shu oyning HR oylik hisobi (bo'lsa: ushlanmalar va to'lanadigan
   * summa, holati) va shu oydagi KPI. O'qituvchi va support darslar bo'yicha oylikni "Oyligim" kartasida ko'radi.
   */
  async myPay(userId: number) {
    const month = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tashkent' }).slice(0, 7);
    const [row] = await this.dataSource.query(
      `SELECT COALESCE(CASE WHEN e.pay_type = 'monthly' AND e.pay_amount > 0 THEN e.pay_amount END, u.monthly_salary, 0)::float8 AS salary,
              e.id AS "employeeId"
         FROM users u LEFT JOIN employees e ON e.user_id = u.id WHERE u.id = $1`, [userId]);
    const payroll = row?.employeeId
      ? (await this.dataSource.query(
          `SELECT month, base::float8 AS base, net::float8 AS net, status, absent_days AS "absentDays", late_times AS "lateTimes",
                  (COALESCE(absent_deduction, 0) + COALESCE(unpaid_deduction, 0) + COALESCE(late_deduction, 0) + COALESCE(leave_fine, 0)
                   + COALESCE(exam_fine, 0) + COALESCE(absent_fine, 0) + COALESCE(course_fine, 0) + COALESCE(probation_deduction, 0)
                   + COALESCE(early_fine, 0) + COALESCE(break_fine, 0) + COALESCE(no_checkout_fine, 0) + COALESCE(permit_fine, 0))::float8 AS deductions,
                  COALESCE(attendance_bonus, 0)::float8 AS "attendanceBonus",
                  adjustments_total::float8 AS adjustments
             FROM hr_payroll WHERE employee_id = $1 ORDER BY month DESC LIMIT 1`, [row.employeeId]))[0] ?? null
      : null;
    const [kpi] = await this.dataSource.query(
      `SELECT COALESCE(SUM(amount), 0)::float8 AS total FROM kpi_entries WHERE user_id = $1 AND period = $2`, [userId, month]);
    // Shu oy berilgan avans va oylik (har biri: qachon, qancha, naqd/karta).
    const payouts = await this.dataSource.query(
      `SELECT kind, amount::float8 AS amount, method, created_at AS "createdAt" FROM salary_payouts
        WHERE user_id = $1 AND month = $2 AND cancelled_at IS NULL ORDER BY created_at`, [userId, month]);
    return { month, salary: row?.salary ?? 0, payroll, kpi: kpi?.total ?? 0, payouts };
  }

  /** Xodim o'z profil rasmini almashtiradi (bo'sh qator — olib tashlaydi). */
  async setAvatar(userId: number, avatarUrl: string) {
    const user = await this.users.findOneBy({ id: userId });
    if (!user) throw new NotFoundException('Foydalanuvçi topilmadi.');
    const previous = user.avatarUrl;
    user.avatarUrl = avatarUrl.trim() || null;
    const saved = await this.users.save(user);
    if (previous !== saved.avatarUrl) await this.uploads.remove(previous);
    return { avatarUrl: saved.avatarUrl };
  }
}
