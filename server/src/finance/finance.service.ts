import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { daysAgo, isoDate, parseDate } from '../common/dates.js';
import { likeTerm, paginateArray, queryPaged, WhereBuilder, type PageParams, type Paged } from '../common/pagination.js';
import { returnedRows } from '../common/returned-rows.js';
import { awardKpi } from '../kpi/kpi-rules.js';
import { MEMBER_FEE, MEMBER_MONTHS } from './owed.js';
import { UploadsService } from '../uploads/uploads.service.js';
import { COURSE_NAMES } from '../students/courses.js';
import { PAYMENT_METHOD_LABEL_MAX, type CreateExpenseDto, type CreatePaymentDto, type UpdatePaymentMethodDto } from './finance.dto.js';

const PAYMENT_SELECT = `
  SELECT p.id, p.student_id AS "studentId", s.full_name AS "studentName",
         p.group_id AS "groupId", g.name AS "groupName",
         p.amount::float8 AS amount, p.method, p.paid_at::text AS "paidAt",
         p.note, p.receipt_url AS "receiptUrl", p.created_at AS "createdAt", u.full_name AS "createdByName"
  FROM payments p
  JOIN student_intakes s ON s.id = p.student_id
  LEFT JOIN groups g ON g.id = p.group_id
  LEFT JOIN users u ON u.id = p.created_by`;

const EXPENSE_SELECT = `
  SELECT e.id, e.category, e.amount::float8 AS amount,
         e.spent_at::text AS "spentAt", e.note, e.receipt_url AS "receiptUrl", e.created_at AS "createdAt",
         u.full_name AS "createdByName"
  FROM expenses e LEFT JOIN users u ON u.id = e.created_by`;

export type ReportPayment = { studentName: string; groupName: string | null; amount: number; method: string; paidAt: string; note: string; createdByName: string | null };
export type ReportExpense = { category: string; amount: number; spentAt: string; note: string; createdByName: string | null };
export type ReportDebt = { fullName: string; phone: string; parentPhone: string; groups: string; expected: number; paid: number; debt: number; monthsBehind: number; lastPaymentAt: string | null };

@Injectable()
export class FinanceService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly uploads: UploadsService,
  ) {}

  private range(from?: string, to?: string) {
    return {
      from: parseDate(from, daysAgo(30)),
      to: parseDate(to, isoDate(new Date())),
    };
  }

  // ---- To'lovlar (tushum) ----

  async listPayments(
    from?: string,
    to?: string,
    filters: { q?: string; method?: string; groupId?: number; paging?: PageParams | null } = {},
  ) {
    const range = this.range(from, to);
    const where = new WhereBuilder()
      .add((p) => `p.paid_at >= ${p}::date`, range.from)
      .add((p) => `p.paid_at <= ${p}::date`, range.to)
      .add((p) => `p.method = ${p}`, filters.method)
      .add((p) => `p.group_id = ${p}::int`, filters.groupId)
      .add((p) => `(lower(s.full_name) LIKE ${p} OR lower(p.note) LIKE ${p})`, likeTerm(filters.q));
    const result = await queryPaged(this.dataSource, {
      select: PAYMENT_SELECT,
      countFrom: `SELECT COUNT(*)::int AS n FROM payments p
                  JOIN student_intakes s ON s.id = p.student_id`,
      where,
      orderBy: 'p.paid_at DESC, p.id DESC',
      paging: filters.paging ?? null,
      legacyLimit: 1000,
    });
    if (Array.isArray(result)) return result;
    const [sum] = await this.dataSource.query(
      `SELECT COALESCE(SUM(p.amount), 0)::float8 AS total FROM payments p
       JOIN student_intakes s ON s.id = p.student_id ${where.sql}`,
      where.params,
    );
    return { ...result, totalAmount: sum.total as number };
  }

  async createPayment(dto: CreatePaymentDto, userId: number) {
    const [student] = await this.dataSource.query(
      `SELECT id, full_name AS "fullName" FROM student_intakes WHERE id = $1`,
      [dto.studentId],
    );
    if (!student) throw new BadRequestException('Öquvçi topilmadi.');

    if (dto.groupId !== undefined) {
      const [member] = await this.dataSource.query(
        `SELECT 1 FROM group_members WHERE group_id = $1 AND student_id = $2`,
        [dto.groupId, dto.studentId],
      );
      if (!member) {
        throw new BadRequestException('Öquvçi bu guruh a’zosi emas.');
      }
    }

    const method = dto.method ?? 'cash';
    const [allowed] = await this.dataSource.query(`SELECT 1 FROM payment_methods WHERE key = $1 AND active`, [method]);
    if (!allowed) throw new BadRequestException('To‘lov usuli noto‘g‘ri yoki o‘chirilgan.');

    const rows = await this.dataSource.query(
      `INSERT INTO payments (student_id, group_id, amount, method, paid_at, note, created_by, receipt_url)
       VALUES ($1, $2, $3, $4, COALESCE($5::date, current_date), $6, $7, $8)
       RETURNING id`,
      [
        dto.studentId,
        dto.groupId ?? null,
        dto.amount,
        method,
        dto.paidAt ?? null,
        dto.note?.trim() ?? '',
        userId,
        dto.receiptUrl || null,
      ],
    );
    await awardKpi(this.dataSource, { userId, ruleKey: 'payment_recorded', refType: 'payment', refId: rows[0].id, label: `Tölov: ${student.fullName}` });
    const [payment] = await this.dataSource.query(`${PAYMENT_SELECT} WHERE p.id = $1`, [rows[0].id]);
    return payment;
  }

  // ---- To'lov usullari ro'yxati ----

  /** Hamma usullar (yashirinlari ham, eski to'lovlar nomini ko'rsatishi uchun); `active` bo'yicha tanlanadi. */
  listPaymentMethods() {
    return this.dataSource.query(`SELECT key, label, active FROM payment_methods ORDER BY sort, created_at, key`);
  }

  private cleanMethodLabel(raw: string): string {
    const label = raw.trim().replace(/\s+/g, ' ');
    if (label.length < 2) throw new BadRequestException('Usul nomi kamida 2 belgi bo‘lsin.');
    if (label.length > PAYMENT_METHOD_LABEL_MAX) throw new BadRequestException(`Usul nomi ${PAYMENT_METHOD_LABEL_MAX} belgidan oshmasin.`);
    return label;
  }

  async createPaymentMethod(rawLabel: string) {
    const label = this.cleanMethodLabel(rawLabel);
    const [same] = await this.dataSource.query(`SELECT 1 FROM payment_methods WHERE lower(label) = lower($1)`, [label]);
    if (same) throw new ConflictException('Bunday to‘lov usuli bor.');
    const [row] = await this.dataSource.query(
      `INSERT INTO payment_methods (key, label, sort)
       VALUES ('m' || nextval('payment_method_key_seq'), $1, COALESCE((SELECT max(sort) FROM payment_methods), 0) + 1)
       RETURNING key, label, active`,
      [label],
    );
    return row;
  }

  async updatePaymentMethod(key: string, dto: UpdatePaymentMethodDto) {
    const [current] = await this.dataSource.query(`SELECT key, label, active FROM payment_methods WHERE key = $1`, [key]);
    if (!current) throw new NotFoundException('To‘lov usuli topilmadi.');
    const label = dto.label === undefined ? current.label : this.cleanMethodLabel(dto.label);
    const active = dto.active ?? current.active;
    if (label.toLowerCase() !== String(current.label).toLowerCase()) {
      const [same] = await this.dataSource.query(`SELECT 1 FROM payment_methods WHERE lower(label) = lower($1) AND key <> $2`, [label, key]);
      if (same) throw new ConflictException('Bunday to‘lov usuli bor.');
    }
    if (current.active && !active) {
      const [{ count }] = await this.dataSource.query(`SELECT count(*)::int AS count FROM payment_methods WHERE active AND key <> $1`, [key]);
      if (count === 0) throw new BadRequestException('Kamida bitta faol to‘lov usuli qolishi kerak.');
    }
    const [row] = returnedRows(await this.dataSource.query(`UPDATE payment_methods SET label = $2, active = $3 WHERE key = $1 RETURNING key, label, active`, [key, label, active]));
    return row;
  }

  /**
   * Oylik reja: shu oy guruhlarga qo'shilgan hamma o'quvchining to'lashi kerak summasi (suhbatda kelishilgan narx;
   * oy ichida kelgan o'quvchida birinchi oy summasi). Kirim: shu oy qabul qilingan to'lovlar. Mukofot: moliyachining shu oy KPI'si.
   */
  async monthPlan(monthParam: string | undefined, userId: number, role: string) {
    const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam ?? '') ? (monthParam as string) : isoDate(new Date()).slice(0, 7);
    const start = `${month}-01`;
    const [plan] = await this.dataSource.query(
      `SELECT COALESCE(SUM(CASE
                WHEN date_trunc('month', m.joined_at AT TIME ZONE 'Asia/Tashkent')::date = $1::date
                  THEN COALESCE(m.first_month_fee, ${MEMBER_FEE})
                WHEN m.joined_at AT TIME ZONE 'Asia/Tashkent' < $1::date THEN ${MEMBER_FEE}
                ELSE 0 END), 0)::float8 AS plan,
              COUNT(*) FILTER (WHERE (m.joined_at AT TIME ZONE 'Asia/Tashkent')::date < ($1::date + interval '1 month'))::int AS students
       FROM group_members m JOIN groups g ON g.id = m.group_id
       WHERE g.is_active AND (m.joined_at AT TIME ZONE 'Asia/Tashkent')::date < ($1::date + interval '1 month')`,
      [start],
    );
    const [income] = await this.dataSource.query(
      `SELECT COALESCE(SUM(amount), 0)::float8 AS income FROM payments
        WHERE paid_at >= $1::date AND paid_at < ($1::date + interval '1 month')`,
      [start],
    );
    // Mukofot: moliyachining o'z KPI'si; superadmin va boshqalar ko'rganda hamma moliyachilar yig'indisi.
    const [reward] = await this.dataSource.query(
      `SELECT COALESCE(SUM(e.amount), 0)::float8 AS reward
         FROM kpi_entries e JOIN users u ON u.id = e.user_id
        WHERE e.period = $1 AND u.role = 'accountant' AND ($2::boolean OR e.user_id = $3)`,
      [month, role !== 'accountant', userId],
    );
    const percent = plan.plan > 0 ? Math.round((income.income / plan.plan) * 1000) / 10 : 0;
    return { month, plan: plan.plan, students: plan.students, income: income.income, percent, reward: reward.reward };
  }

  async coursePrices() {
    const rows: { course: string; price: number }[] = await this.dataSource.query(
      `SELECT course_name AS course, monthly_price::float8 AS price FROM course_prices`,
    );
    const byName = new Map(rows.map((row) => [row.course, row.price]));
    return COURSE_NAMES.map((course) => ({ course, price: byName.get(course) ?? 0 }));
  }

  async saveCoursePrices(items: { course: string; price: number }[]) {
    const known = new Set(COURSE_NAMES);
    for (const item of items) {
      if (!known.has(item.course)) throw new BadRequestException(`Noma’lum kurs: ${item.course}`);
    }
    await this.dataSource.transaction(async (manager) => {
      for (const item of items) {
        await manager.query(
          `INSERT INTO course_prices (course_name, monthly_price) VALUES ($1, $2)
           ON CONFLICT (course_name) DO UPDATE SET monthly_price = EXCLUDED.monthly_price, updated_at = now()`,
          [item.course, item.price],
        );
      }
    });
    return this.coursePrices();
  }

  async deletePayment(id: number) {
    const deleted = returnedRows(
      await this.dataSource.query(`DELETE FROM payments WHERE id = $1 RETURNING id, receipt_url`, [id]),
    );
    if (!deleted[0]) throw new NotFoundException('Tölov topilmadi.');
    await this.dataSource.query(`DELETE FROM kpi_entries WHERE rule_key = 'payment_recorded' AND ref_type = 'payment' AND ref_id = $1`, [String(id)]);
    await this.uploads.remove((deleted[0] as { receipt_url?: string }).receipt_url);
    return { message: 'Tölov öçirildi.' };
  }

  // ---- Xarajatlar ----

  async listExpenses(
    from?: string,
    to?: string,
    filters: { q?: string; category?: string; paging?: PageParams | null } = {},
  ) {
    const range = this.range(from, to);
    const where = new WhereBuilder()
      .add((p) => `e.spent_at >= ${p}::date`, range.from)
      .add((p) => `e.spent_at <= ${p}::date`, range.to)
      .add((p) => `e.category = ${p}`, filters.category)
      .add((p) => `(lower(e.category) LIKE ${p} OR lower(e.note) LIKE ${p})`, likeTerm(filters.q));
    const result = await queryPaged(this.dataSource, {
      select: EXPENSE_SELECT,
      countFrom: 'SELECT COUNT(*)::int AS n FROM expenses e',
      where,
      orderBy: 'e.spent_at DESC, e.id DESC',
      paging: filters.paging ?? null,
      legacyLimit: 1000,
    });
    if (Array.isArray(result)) return result;
    const [sum] = await this.dataSource.query(
      `SELECT COALESCE(SUM(e.amount), 0)::float8 AS total FROM expenses e ${where.sql}`,
      where.params,
    );
    return { ...result, totalAmount: sum.total as number };
  }

  async createExpense(dto: CreateExpenseDto, userId: number) {
    const rows = await this.dataSource.query(
      `INSERT INTO expenses (category, amount, spent_at, note, created_by, receipt_url)
       VALUES ($1, $2, COALESCE($3::date, current_date), $4, $5, $6) RETURNING id`,
      [dto.category.trim(), dto.amount, dto.spentAt ?? null, dto.note?.trim() ?? '', userId, dto.receiptUrl || null],
    );
    const [expense] = await this.dataSource.query(`${EXPENSE_SELECT} WHERE e.id = $1`, [rows[0].id]);
    return expense;
  }

  async deleteExpense(id: number) {
    const deleted = returnedRows(
      await this.dataSource.query(`DELETE FROM expenses WHERE id = $1 RETURNING id, receipt_url`, [id]),
    );
    if (!deleted[0]) throw new NotFoundException('Xarajat topilmadi.');
    await this.uploads.remove((deleted[0] as { receipt_url?: string }).receipt_url);
    return { message: 'Xarajat öçirildi.' };
  }

  // ---- Qarzdorlar ----

  /**
   * Faol guruhlardagi o'quvchilarning to'lov qarzi.
   *
   * Hisob: har bir faol guruh uchun `oylik narx × guruhga qo'shilgan oydan hozirgi oygacha
   * (ikkalasi ham kiradi) oylar soni` — kutilgan summa. To'langan summa — o'quvchining
   * guruhsiz yoki faol guruhga bog'langan to'lovlari. Qarz = kutilgan − to'langan (> 0).
   * Narxi belgilanmagan (0) guruhlar hisobga olinmaydi.
   */
  /** Birinchi oy summasi hali kiritilmagan a'zolar (so'nggi 90 kun) va kunlar/darslar bo'yicha taklif. */
  async debts(groupId?: number, filters: { q?: string; paging?: PageParams | null } = {}) {
    const rows: {
      studentId: string;
      fullName: string;
      phone: string;
      parentPhone: string;
      groups: string;
      monthlyTotal: number;
      expected: number;
      paid: number;
      debt: number;
      lastPaymentAt: string | null;
      lastReminderAt: string | null;
    }[] = await this.dataSource.query(
      `WITH enrolled AS (
         SELECT m.student_id, g.id AS group_id, g.name, ${MEMBER_FEE} AS monthly_fee, m.first_month_fee,
                ${MEMBER_MONTHS} AS months
         FROM group_members m
         JOIN groups g ON g.id = m.group_id
         WHERE g.is_active AND ${MEMBER_FEE} > 0
           AND ($1::int IS NULL OR g.id = $1::int)
       ),
       owed AS (
         SELECT student_id,
                string_agg(name, ', ' ORDER BY name) AS groups,
                SUM(monthly_fee)::float8 AS monthly_total,
                -- Birinchi oy: moliyachi kiritgan summa (kiritilmagan bo'lsa to'liq oylik); ikkinchi oydan to'liq narx.
                SUM(CASE WHEN months = 0 THEN 0
                         WHEN first_month_fee IS NOT NULL THEN first_month_fee + monthly_fee * (months - 1)
                         ELSE monthly_fee * months END)::float8 AS expected
         FROM enrolled GROUP BY student_id
       ),
       paid AS (
         SELECT p.student_id, SUM(p.amount)::float8 AS paid, MAX(p.paid_at)::text AS last_payment_at
         FROM payments p
         LEFT JOIN groups pg ON pg.id = p.group_id
         WHERE p.student_id IN (SELECT student_id FROM owed)
           AND (p.group_id IS NULL OR pg.is_active)
         GROUP BY p.student_id
       )
       SELECT s.id AS "studentId", s.full_name AS "fullName", s.phone1 AS phone,
              COALESCE(NULLIF(s.father_phone, ''), NULLIF(s.mother_phone, ''), '') AS "parentPhone",
              o.groups, o.monthly_total AS "monthlyTotal", o.expected,
              COALESCE(pd.paid, 0) AS paid,
              (o.expected - COALESCE(pd.paid, 0)) AS debt,
              pd.last_payment_at AS "lastPaymentAt",
              (SELECT MAX(n.created_at) FROM notifications n
               WHERE n.student_id = s.id AND n.kind = 'debt_reminder'
                 AND n.status IN ('sent', 'logged')) AS "lastReminderAt"
       FROM owed o
       JOIN student_intakes s ON s.id = o.student_id
       LEFT JOIN paid pd ON pd.student_id = o.student_id
       WHERE o.expected - COALESCE(pd.paid, 0) > 0
       ORDER BY debt DESC, s.full_name`,
      [groupId ?? null],
    );

    const term = filters.q?.trim().toLowerCase();
    const items = rows
      .map((row) => ({
        ...row,
        monthsBehind: row.monthlyTotal > 0 ? Math.ceil(row.debt / row.monthlyTotal) : 0,
      }))
      .filter(
        (row) =>
          !term ||
          row.fullName.toLowerCase().includes(term) ||
          row.groups.toLowerCase().includes(term) ||
          [row.phone, row.parentPhone].some((phone) => phone.includes(term)),
      );
    const totals = {
      students: items.length,
      debt: items.reduce((sum, item) => sum + item.debt, 0),
    };
    if (!filters.paging) return { items, totals };
    const page: Paged<(typeof items)[number]> = paginateArray(items, filters.paging);
    return { ...page, totals };
  }

  // ---- Excel hisobot uchun ma'lumot ----

  /** Davr bo'yicha barcha to'lov va xarajatlar (sahifalashsiz, har biri 20 000 tagacha), joriy qarzlar va 12 oylik xulosa. */
  async reportData(from?: string, to?: string) {
    const range = this.range(from, to);
    if (range.from > range.to) throw new BadRequestException('Boşlaniş sanasi tugaş sanasidan keyin bölişi mumkin emas.');
    const MAX_ROWS = 20_000;
    const payments: ReportPayment[] = await this.dataSource.query(
      `${PAYMENT_SELECT} WHERE p.paid_at >= $1::date AND p.paid_at <= $2::date ORDER BY p.paid_at, p.id LIMIT ${MAX_ROWS + 1}`,
      [range.from, range.to],
    );
    const expenses: ReportExpense[] = await this.dataSource.query(
      `${EXPENSE_SELECT} WHERE e.spent_at >= $1::date AND e.spent_at <= $2::date ORDER BY e.spent_at, e.id LIMIT ${MAX_ROWS + 1}`,
      [range.from, range.to],
    );
    const debts = (await this.debts(undefined, {})) as { items: ReportDebt[]; totals: { students: number; debt: number } };
    const summary = await this.summary(12);
    const truncated = payments.length > MAX_ROWS || expenses.length > MAX_ROWS;
    return {
      range,
      payments: payments.slice(0, MAX_ROWS),
      expenses: expenses.slice(0, MAX_ROWS),
      debts,
      summary,
      truncated,
    };
  }

  // ---- Xulosa ----

  /**
   * Oxirgi `months` oy bo'yicha tushum, xarajat va kitob buyurtmalariga
   * to'langan summa. Kitob buyurtmasi buyurtma sanasi oyiga qo'shiladi.
   */
  async summary(months: number) {
    const rows: {
      month: string;
      income: number;
      expenses: number;
      bookSpend: number;
    }[] = await this.dataSource.query(
      `WITH months AS (
         SELECT date_trunc('month', current_date) - make_interval(months => n) AS m
         FROM generate_series(0, $1::int - 1) n
       )
       SELECT to_char(m, 'YYYY-MM') AS month,
         COALESCE((SELECT SUM(amount) FROM payments
                   WHERE date_trunc('month', paid_at) = m), 0)::float8 AS income,
         COALESCE((SELECT SUM(amount) FROM expenses
                   WHERE date_trunc('month', spent_at) = m), 0)::float8 AS expenses,
         COALESCE((SELECT SUM(paid_amount) FROM book_orders
                   WHERE status <> 'cancelled'
                     AND date_trunc('month', created_at) = m), 0)::float8 AS "bookSpend"
       FROM months ORDER BY m`,
      [months],
    );

    const totals = rows.reduce(
      (acc, row) => ({
        income: acc.income + row.income,
        expenses: acc.expenses + row.expenses,
        bookSpend: acc.bookSpend + row.bookSpend,
      }),
      { income: 0, expenses: 0, bookSpend: 0 },
    );

    return {
      months: rows.map((row) => ({
        ...row,
        balance: row.income - row.expenses - row.bookSpend,
      })),
      totals: { ...totals, balance: totals.income - totals.expenses - totals.bookSpend },
    };
  }
}
