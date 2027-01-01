import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import type { FilialScope } from '../filials/filial-scope.js';
import type { CreateEmployeeDto, UpdateEmployeeDto } from './dto/employee.dto.js';
import { EMPLOYEE_STATUSES } from './hr-import-logic.js';
import { positionKey } from './hr-sync-logic.js';
import { likeTerm } from '../common/pagination.js';

export type EmployeeListQuery = { q?: string; status?: string; departmentId?: number };

const FULL_NAME = `trim(concat_ws(' ', e.last_name, e.first_name, e.middle_name))`;

/** Ro'yxat va karta uchun bir xil ustunlar (PINFL va pasport faqat kartada). */
const LIST_COLUMNS = `
  e.id, ${FULL_NAME} AS "fullName", e.last_name AS "lastName", e.first_name AS "firstName", e.middle_name AS "middleName",
  e.filial_id AS "filialId", f.name AS "filialName",
  e.department_id AS "departmentId", d.name AS "departmentName", e.position_id AS "positionId", p.name AS "positionName",
  e.phone, e.email, to_char(e.birth_date, 'YYYY-MM-DD') AS "birthDate", to_char(e.hire_date, 'YYYY-MM-DD') AS "hireDate",
  e.status, e.pay_type AS "payType", e.pay_amount::float8 AS "payAmount", e.user_id AS "userId",
  e.shift_id AS "shiftId", sh.name AS "shiftName",
  to_char(COALESCE(e.shift_start_override, sh.start_time), 'HH24:MI') AS "shiftStart", to_char(COALESCE(e.shift_end_override, sh.end_time), 'HH24:MI') AS "shiftEnd",
  (e.shift_start_override IS NOT NULL) AS "shiftCustom"`;

const JOINS = `
  FROM employees e
  LEFT JOIN filials f ON f.id = e.filial_id
  LEFT JOIN hr_departments d ON d.id = e.department_id
  LEFT JOIN hr_positions p ON p.id = e.position_id
  LEFT JOIN hr_shifts sh ON sh.id = e.shift_id`;

const COLUMN_BY_FIELD: Record<string, string> = {
  lastName: 'last_name', firstName: 'first_name', middleName: 'middle_name', birthDate: 'birth_date', gender: 'gender',
  passportSeries: 'passport_series', pinfl: 'pinfl', phone: 'phone', email: 'email', filialId: 'filial_id',
  departmentId: 'department_id', positionId: 'position_id', hireDate: 'hire_date', status: 'status', payType: 'pay_type',
  payAmount: 'pay_amount', address: 'address', emergencyName: 'emergency_name', emergencyPhone: 'emergency_phone',
  education: 'education', notes: 'notes', dismissedAt: 'dismissed_at', dismissedReason: 'dismissed_reason', userId: 'user_id',
};

const isUnique = (error: unknown) => (error as { code?: string })?.code === '23505';

/** Faol sinov davrining hamma kunlari to'langan (sinov tugagan, qaror kutilmoqda). */
const PROBATION_DONE = `EXISTS (SELECT 1 FROM hr_probations pr WHERE pr.employee_id = e.id AND pr.status = 'active' AND (SELECT count(*) FROM hr_probation_payments x WHERE x.probation_id = pr.id) >= pr.days)`;

@Injectable()
export class HrService {
  constructor(private readonly dataSource: DataSource) {}

  private scopeSql(scope: FilialScope, param: string): string {
    return scope.all ? `(e.filial_id = ANY(${param}::int[]) OR e.filial_id IS NULL)` : `e.filial_id = ANY(${param}::int[])`;
  }

  async list(query: EmployeeListQuery, scope: FilialScope) {
    const params: unknown[] = [scope.ids];
    const where = [this.scopeSql(scope, '$1')];
    const q = (query.q ?? '').trim();
    if (q) {
      params.push(likeTerm(q));
      where.push(`(tt_fold(${FULL_NAME}) LIKE $${params.length} OR e.phone LIKE $${params.length} OR e.pinfl LIKE $${params.length})`);
    }
    // "Sinov tugaganlar": sinovda, lekin hamma sinov kunlari o'tgan (qaror kutilmoqda); "Sinovdagilar" — hali tugamaganlar.
    if (query.status === 'probation_done') {
      where.push(`e.status = 'probation' AND ${PROBATION_DONE}`);
    } else if (query.status === 'probation_active') {
      // "Sinovdagilar" yorlig'i: sinovi hali tugamaganlar. "Barchasi"dagi "Sinovda" filtri esa hammasini ko'rsatadi.
      where.push(`e.status = 'probation' AND NOT ${PROBATION_DONE}`);
    } else if (query.status && (EMPLOYEE_STATUSES as readonly string[]).includes(query.status)) {
      params.push(query.status);
      where.push(`e.status = $${params.length}`);
    }
    if (query.departmentId) {
      params.push(query.departmentId);
      where.push(`e.department_id = $${params.length}`);
    }
    const items = await this.dataSource.query(
      `SELECT ${LIST_COLUMNS}, (SELECT u.full_name FROM users u WHERE u.id = e.user_id) AS "userName"
       ${JOINS} WHERE ${where.join(' AND ')} ORDER BY e.last_name, e.first_name LIMIT 1000`,
      params,
    );
    const [stats] = await this.dataSource.query(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE e.status = 'active')::int AS active,
              count(*) FILTER (WHERE e.status = 'probation')::int AS probation,
              count(*) FILTER (WHERE e.status = 'probation' AND ${PROBATION_DONE})::int AS "probationDone",
              count(*) FILTER (WHERE e.status = 'leave')::int AS leave,
              count(*) FILTER (WHERE e.status = 'dismissed')::int AS dismissed
       FROM employees e WHERE ${this.scopeSql(scope, '$1')}`,
      [scope.ids],
    );
    return { items, stats };
  }

  async get(id: number, scope: FilialScope) {
    const [row] = await this.dataSource.query(
      `SELECT ${LIST_COLUMNS}, e.gender, e.passport_series AS "passportSeries", e.pinfl, e.address,
              e.emergency_name AS "emergencyName", e.emergency_phone AS "emergencyPhone", e.education, e.notes,
              to_char(e.dismissed_at, 'YYYY-MM-DD') AS "dismissedAt", e.dismissed_reason AS "dismissedReason",
              (SELECT u.full_name FROM users u WHERE u.id = e.user_id) AS "userName",
              (e.face_embeddings IS NOT NULL) AS "hasFace", COALESCE(jsonb_array_length(e.face_embeddings), 0)::int AS "faceSamples", e.face_source AS "faceSource"
       ${JOINS} WHERE e.id = $1 AND ${this.scopeSql(scope, '$2')}`,
      [id, scope.ids],
    );
    if (!row) throw new NotFoundException('Xodim topilmadi.');
    return row;
  }

  async create(dto: CreateEmployeeDto, scope: FilialScope, canSetPay = true) {
    // Oylikni faqat superadmin qo'yadi: boshqalar yaratganda summa 0, ishga qabulda sozlamadan olinadi.
    if (!canSetPay) dto = { ...dto, payType: 'monthly', payAmount: 0 };
    this.assertFilialAllowed(dto.filialId ?? null, scope);
    const id = await this.dataSource.transaction(async (manager) => {
      await this.assertRefs(manager, dto);
      // Bir odamga ikkinchi karta ochilmasin: Telegram, davomat va yuz namunasi bitta kartaga bog'lanadi.
      const digits = String(dto.phone ?? '').replace(/\D/g, '').slice(-9);
      if (digits.length === 9) {
        const [dup] = await manager.query(
          `SELECT id, trim(concat_ws(' ', last_name, first_name)) AS name FROM employees
           WHERE status <> 'dismissed' AND right(regexp_replace(coalesce(phone, ''), '\\D', '', 'g'), 9) = $1 LIMIT 1`, [digits]);
        if (dup) throw new ConflictException(`Bu telefon raqamli xodim allaqachon bor: ${dup.name} (karta №${dup.id}). Yangi karta ochmang, uning kartasini tahrirlang.`);
      }
      const values = this.toColumns(dto as unknown as Record<string, unknown>);
      if (dto.status === 'dismissed') values.dismissed_at ??= new Date().toISOString().slice(0, 10);
      const columns = Object.keys(values);
      try {
        const [created] = await manager.query(
          `INSERT INTO employees (${columns.join(', ')}) VALUES (${columns.map((_c, i) => `$${i + 1}`).join(', ')}) RETURNING id`,
          columns.map((column) => values[column]),
        );
        return created.id as number;
      } catch (error) {
        throw this.mapUnique(error);
      }
    });
    return this.get(id, scope);
  }

  async update(id: number, dto: UpdateEmployeeDto, scope: FilialScope, canSetPay = true) {
    if (!canSetPay) {
      const { payType: _payType, payAmount: _payAmount, ...rest } = dto;
      dto = rest;
    }
    const current = await this.get(id, scope);
    if (dto.filialId !== undefined) this.assertFilialAllowed(dto.filialId ?? null, scope);
    await this.dataSource.transaction(async (manager) => {
      const merged = { ...current, ...dto } as unknown as CreateEmployeeDto;
      await this.assertRefs(manager, merged, id);
      const values = this.toColumns(dto as unknown as Record<string, unknown>);
      if (dto.status !== undefined && dto.status !== 'dismissed') {
        values.dismissed_at = null;
        values.dismissed_reason = null;
      } else if (dto.status === 'dismissed' && current.status !== 'dismissed') {
        values.dismissed_at ??= new Date().toISOString().slice(0, 10);
      }
      const columns = Object.keys(values);
      if (columns.length === 0) return;
      try {
        await manager.query(
          `UPDATE employees SET ${columns.map((column, i) => `${column} = $${i + 1}`).join(', ')}, updated_at = now() WHERE id = $${columns.length + 1}`,
          [...columns.map((column) => values[column]), id],
        );
      } catch (error) {
        throw this.mapUnique(error);
      }
      // Oylik bitta manbada: kartadagi oylik tizim hisobidagi oylikka ham yoziladi (KPI va Analitika shundan oladi).
      if (dto.payAmount !== undefined || dto.payType !== undefined) {
        await manager.query(
          `UPDATE users u SET monthly_salary = CASE WHEN e.pay_type = 'monthly' AND e.pay_amount > 0 THEN e.pay_amount ELSE NULL END
             FROM employees e WHERE e.id = $1 AND u.id = e.user_id`, [id]);
      }
    });
    return this.get(id, scope);
  }

  /** Bo'limlar, ularning lavozimlari va xodim soni. */
  async structure() {
    return this.dataSource.query(`
      SELECT d.id, d.name,
        (SELECT count(*)::int FROM employees e WHERE e.department_id = d.id) AS "employeeCount",
        COALESCE((SELECT json_agg(json_build_object('id', p.id, 'name', p.name, 'shiftId', p.shift_id) ORDER BY p.name)
                  FROM hr_positions p WHERE p.department_id = d.id), '[]'::json) AS positions
      FROM hr_departments d ORDER BY d.name`);
  }

  async createDepartment(name: string) {
    return this.dataSource.transaction((manager) => this.ensureDepartment(manager, name));
  }

  async createPosition(departmentId: number, name: string) {
    return this.dataSource.transaction(async (manager) => {
      const [department] = await manager.query(`SELECT id FROM hr_departments WHERE id = $1`, [departmentId]);
      if (!department) throw new BadRequestException('Bölim topilmadi.');
      return this.ensurePosition(manager, departmentId, name);
    });
  }

  /** Tizim foydalanuvchisiga bog'lash uchun: hali xodim kartasiga bog'lanmagan faol foydalanuvchilar (talaba emas). */
  async linkableUsers(scope: FilialScope) {
    return this.dataSource.query(
      `SELECT u.id, u.full_name AS "fullName", u.role, u.phone FROM users u
       WHERE u.is_active AND u.role <> 'student' AND u.role <> 'tablet'
         AND NOT EXISTS (SELECT 1 FROM employees e WHERE e.user_id = u.id)
         AND (u.filial_id = ANY($1::int[]) OR u.filial_id IS NULL)
       ORDER BY u.full_name`,
      [scope.ids],
    );
  }

  // ---- yordamchilar (import ham ishlatadi) ----

  async ensureDepartment(manager: EntityManager, name: string): Promise<{ id: number; name: string }> {
    const clean = name.trim().replace(/\s+/g, ' ');
    const [found] = await manager.query(`SELECT id, name FROM hr_departments WHERE lower(name) = lower($1)`, [clean]);
    if (found) return found;
    const [created] = await manager.query(`INSERT INTO hr_departments (name) VALUES ($1) RETURNING id, name`, [clean]);
    return created;
  }

  async ensurePosition(manager: EntityManager, departmentId: number, name: string): Promise<{ id: number; name: string }> {
    const clean = name.trim().replace(/\s+/g, ' ');
    // "Moliyaçi" va "Moliyachi" bitta lavozim: alifbo farqi bilan takror lavozim ochilmaydi.
    const rows: Array<{ id: number; name: string }> = await manager.query(`SELECT id, name FROM hr_positions WHERE department_id = $1`, [departmentId]);
    const found = rows.find((row) => positionKey(row.name) === positionKey(clean));
    if (found) return found;
    const [created] = await manager.query(
      `INSERT INTO hr_positions (department_id, name) VALUES ($1, $2) RETURNING id, name`, [departmentId, clean],
    );
    return created;
  }

  private assertFilialAllowed(filialId: number | null, scope: FilialScope) {
    if (filialId !== null && !scope.allowed.includes(filialId)) throw new BadRequestException('Bu filialga xodim qöşib bölmaydi.');
  }

  private toColumns(source: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [field, column] of Object.entries(COLUMN_BY_FIELD)) {
      if (source[field] !== undefined) out[column] = source[field];
    }
    return out;
  }

  private async assertRefs(manager: EntityManager, dto: Partial<CreateEmployeeDto>, selfId?: number) {
    if (dto.filialId) {
      const [filial] = await manager.query(`SELECT 1 FROM filials WHERE id = $1`, [dto.filialId]);
      if (!filial) throw new BadRequestException('Filial topilmadi.');
    }
    if (dto.positionId) {
      const [position] = await manager.query(`SELECT department_id FROM hr_positions WHERE id = $1`, [dto.positionId]);
      if (!position) throw new BadRequestException('Lavozim topilmadi.');
      if (dto.departmentId && position.department_id !== dto.departmentId) throw new BadRequestException('Lavozim tanlangan bölimga tegişli emas.');
    }
    if (dto.departmentId) {
      const [department] = await manager.query(`SELECT 1 FROM hr_departments WHERE id = $1`, [dto.departmentId]);
      if (!department) throw new BadRequestException('Bölim topilmadi.');
    }
    if (dto.userId) {
      const [user] = await manager.query(`SELECT 1 FROM users WHERE id = $1 AND is_active AND role <> 'student'`, [dto.userId]);
      if (!user) throw new BadRequestException('Foydalanuvçi topilmadi.');
      const [taken] = await manager.query(`SELECT id FROM employees WHERE user_id = $1 AND id <> $2`, [dto.userId, selfId ?? 0]);
      if (taken) throw new ConflictException('Bu foydalanuvçi boşqa xodimga boğlangan.');
    }
  }

  private mapUnique(error: unknown): Error {
    if (isUnique(error)) {
      const text = String((error as { detail?: string; constraint?: string }).constraint ?? '');
      if (text.includes('pinfl')) return new ConflictException('Bu PINFL boşqa xodimda bor.');
      if (text.includes('user')) return new ConflictException('Bu foydalanuvçi boşqa xodimga boğlangan.');
      return new ConflictException('Bunday xodim allaqaçon bor.');
    }
    return error as Error;
  }
}
