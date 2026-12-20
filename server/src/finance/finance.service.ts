import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { daysAgo, isoDate, parseDate } from '../common/dates.js';
import { likeTerm, paginateArray, queryPaged, WhereBuilder, type PageParams, type Paged } from '../common/pagination.js';
import { returnedRows } from '../common/returned-rows.js';
import { awardKpi } from '../kpi/kpi-rules.js';
import { UploadsService } from '../uploads/uploads.service.js';
import { suggestFirstMonthFee } from './first-month.js';
import { FINANCE_PLAN_RULE, PERIOD_RE, planStats } from './finance-plan.js';
import type { CreateExpenseDto, CreatePaymentDto, SetFinanceTargetDto } from './finance.dto.js';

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
  SELECT e.id, e.category, e.filial_id AS "filialId", e.amount::float8 AS amount,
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

  // ---- Filial doirasi ----

  /**
   * Moliyachi (accountant) faqat o'z filialini ko'radi: qaytgan son — filial id.
   * Filial biriktirilmagan moliyachi uchun 0 (hech qaysi filial emas, ya'ni hech narsa ko'rinmaydi).
   * Boshqa rollar uchun undefined (cheklov yo'q).
   */
  async scopeFor(user: { sub: number; role: string }): Promise<number | undefined> {
    if (user.role !== 'accountant') return undefined;
    const [row] = await this.dataSource.query(`SELECT filial_id AS "filialId" FROM users WHERE id = $1`, [user.sub]);
    return row?.filialId ?? 0;
  }

  /** Filial id'ga ko'ra: shu filial guruhlariga tushgan to'lovlar yig'indisi (davr: YYYY-MM). */
  private async collected(filialId: number, period: string): Promise<number> {
    const [row] = await this.dataSource.query(
      `SELECT COALESCE(SUM(p.amount), 0)::float8 AS total
       FROM payments p JOIN groups g ON g.id = p.group_id
       WHERE g.filial_id = $1
         AND p.paid_at >= ($2 || '-01')::date
         AND p.paid_at < (($2 || '-01')::date + interval '1 month')`,
      [filialId, period],
    );
    return row.total as number;
  }

  /**
   * Moliyachining reja mukofotini KPI daftariga yozadi: mukofot = mukofot summasi × bajarilgan foiz.
   * Yozuv har safar qayta hisoblanadi (to'lov qo'shilsa/o'chsa, reja o'zgarsa); 0 bo'lsa yozuv o'chadi.
   */
  private async syncUserPlanKpi(userId: number, period: string): Promise<void> {
    const [row] = await this.dataSource.query(
      `SELECT u.filial_id AS "filialId", u.is_active AS "isActive",
              COALESCE(t.plan, 0)::float8 AS plan, COALESCE(t.bonus, 0)::float8 AS bonus
       FROM users u LEFT JOIN finance_targets t ON t.user_id = u.id
       WHERE u.id = $1 AND u.role = 'accountant'`,
      [userId],
    );
    const refId = `${userId}:${period}`;
    let amount = 0;
    let label = '';
    if (row?.isActive && row.filialId && row.plan > 0) {
      const stats = planStats({ plan: row.plan, bonus: row.bonus, collected: await this.collected(row.filialId, period) });
      amount = stats.bonusAmount;
      label = `Oylik reja ${stats.pct.toFixed(1)}% · ${period}`;
    }
    if (amount > 0) {
      await this.dataSource.query(
        `INSERT INTO kpi_entries (user_id, rule_key, amount, period, ref_type, ref_id, label)
         VALUES ($1, $2, $3, $4, 'plan', $5, $6)
         ON CONFLICT (rule_key, ref_type, ref_id) DO UPDATE SET amount = EXCLUDED.amount, label = EXCLUDED.label`,
        [userId, FINANCE_PLAN_RULE, amount, period, refId, label],
      );
    } else {
      await this.dataSource.query(
        `DELETE FROM kpi_entries WHERE rule_key = $1 AND ref_type = 'plan' AND ref_id = $2`,
        [FINANCE_PLAN_RULE, refId],
      );
    }
  }

  /** Filialdagi barcha moliyachilar KPI'sini qayta hisoblaydi (to'lov o'zgarganda). */
  private async syncFilialPlanKpi(filialId: number | null | undefined, period: string): Promise<void> {
    if (!filialId) return;
    const users: { id: number }[] = await this.dataSource.query(
      `SELECT id FROM users WHERE role = 'accountant' AND filial_id = $1`,
      [filialId],
    );
    for (const user of users) await this.syncUserPlanKpi(user.id, period);
  }

  private async groupFilial(groupId: number | null | undefined): Promise<number | null> {
    if (!groupId) return null;
    const [row] = await this.dataSource.query(`SELECT filial_id AS "filialId" FROM groups WHERE id = $1`, [groupId]);
    return row?.filialId ?? null;
  }

  // ---- Reja, mukofot (KPI) va kunlik jadval ----

  private async currentPeriod(): Promise<string> {
    const [{ period }] = await this.dataSource.query(`SELECT to_char(now() AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM') AS period`);
    return period;
  }

  private async checkedPeriod(period?: string): Promise<string> {
    const value = period || (await this.currentPeriod());
    if (!PERIOD_RE.test(value)) throw new BadRequestException('Davr YYYY-OO körinişida bölsin.');
    return value;
  }

  async filials(scope?: number) {
    return this.dataSource.query(
      `SELECT id, name FROM filials WHERE ($1::int IS NULL OR id = $1::int) ORDER BY name`,
      [scope ?? null],
    );
  }

  /** Moliyachilar rejasi: har biri uchun filial, reja, mukofot, yig'ilgan summa, foiz va KPI'ga yoziladigan mukofot. */
  async planOverview(periodParam: string | undefined, user: { sub: number; role: string }) {
    const period = await this.checkedPeriod(periodParam);
    const onlyUser = user.role === 'accountant' ? user.sub : null;
    const rows: {
      userId: number; fullName: string; filialId: number | null; filialName: string | null; plan: number; bonus: number;
    }[] = await this.dataSource.query(
      `SELECT u.id AS "userId", u.full_name AS "fullName", u.filial_id AS "filialId", f.name AS "filialName",
              COALESCE(t.plan, 0)::float8 AS plan, COALESCE(t.bonus, 0)::float8 AS bonus
       FROM users u
       LEFT JOIN filials f ON f.id = u.filial_id
       LEFT JOIN finance_targets t ON t.user_id = u.id
       WHERE u.role = 'accountant' AND u.is_active = true AND ($1::int IS NULL OR u.id = $1::int)
       ORDER BY f.name NULLS LAST, u.full_name`,
      [onlyUser],
    );
    const items = [];
    for (const row of rows) {
      const collected = row.filialId ? await this.collected(row.filialId, period) : 0;
      items.push({ ...row, collected, ...planStats({ plan: row.plan, bonus: row.bonus, collected }) });
    }
    return { period, items };
  }

  /** Moliyachini filialga biriktiradi va oylik reja/mukofotini belgilaydi (faqat superadmin). */
  async setTarget(userId: number, dto: SetFinanceTargetDto) {
    const [target] = await this.dataSource.query(`SELECT id FROM users WHERE id = $1 AND role = 'accountant'`, [userId]);
    if (!target) throw new NotFoundException('Moliyaçi topilmadi.');
    if (dto.filialId !== null) {
      const [filial] = await this.dataSource.query(`SELECT id FROM filials WHERE id = $1`, [dto.filialId]);
      if (!filial) throw new BadRequestException('Tanlangan filial topilmadi.');
    }
    await this.dataSource.transaction(async (manager) => {
      await manager.query(`UPDATE users SET filial_id = $2 WHERE id = $1`, [userId, dto.filialId]);
      await manager.query(
        `INSERT INTO finance_targets (user_id, plan, bonus) VALUES ($1, $2, $3)
         ON CONFLICT (user_id) DO UPDATE SET plan = EXCLUDED.plan, bonus = EXCLUDED.bonus, updated_at = now()`,
        [userId, dto.plan, dto.bonus],
      );
    });
    await this.syncUserPlanKpi(userId, await this.currentPeriod());
    return { ok: true };
  }

  /** Oylik kunlik jadval: har kun uchun to'lov usullari bo'yicha tushum (filial guruhlari bo'yicha). */
  async dailyTable(periodParam: string | undefined, filialId: number | undefined) {
    const period = await this.checkedPeriod(periodParam);
    const rows: { date: string; method: string; total: number }[] = await this.dataSource.query(
      `SELECT p.paid_at::text AS date, p.method, SUM(p.amount)::float8 AS total
       FROM payments p JOIN groups g ON g.id = p.group_id
       WHERE p.paid_at >= ($1 || '-01')::date AND p.paid_at < (($1 || '-01')::date + interval '1 month')
         AND ($2::int IS NULL OR g.filial_id = $2::int)
       GROUP BY p.paid_at, p.method ORDER BY p.paid_at`,
      [period, filialId ?? null],
    );
    const days = new Map<string, { date: string; cash: number; card: number; transfer: number; total: number }>();
    for (const row of rows) {
      const day = days.get(row.date) ?? { date: row.date, cash: 0, card: 0, transfer: 0, total: 0 };
      if (row.method === 'cash' || row.method === 'card' || row.method === 'transfer') day[row.method] += row.total;
      day.total += row.total;
      days.set(row.date, day);
    }
    const list = [...days.values()];
    const totals = list.reduce(
      (acc, d) => ({ cash: acc.cash + d.cash, card: acc.card + d.card, transfer: acc.transfer + d.transfer, total: acc.total + d.total }),
      { cash: 0, card: 0, transfer: 0, total: 0 },
    );
    return { period, days: list, totals };
  }

  // ---- To'lovlar (tushum) ----

  async listPayments(
    from?: string,
    to?: string,
    filters: { q?: string; method?: string; groupId?: number; filialId?: number; paging?: PageParams | null } = {},
  ) {
    const range = this.range(from, to);
    const where = new WhereBuilder()
      .add((p) => `p.paid_at >= ${p}::date`, range.from)
      .add((p) => `p.paid_at <= ${p}::date`, range.to)
      .add((p) => `p.method = ${p}`, filters.method)
      .add((p) => `p.group_id = ${p}::int`, filters.groupId)
      .add((p) => `g.filial_id = ${p}::int`, filters.filialId)
      .add((p) => `(lower(s.full_name) LIKE ${p} OR lower(p.note) LIKE ${p})`, likeTerm(filters.q));
    const result = await queryPaged(this.dataSource, {
      select: PAYMENT_SELECT,
      countFrom: `SELECT COUNT(*)::int AS n FROM payments p
                  JOIN student_intakes s ON s.id = p.student_id
                  LEFT JOIN groups g ON g.id = p.group_id`,
      where,
      orderBy: 'p.paid_at DESC, p.id DESC',
      paging: filters.paging ?? null,
      legacyLimit: 1000,
    });
    if (Array.isArray(result)) return result;
    const [sum] = await this.dataSource.query(
      `SELECT COALESCE(SUM(p.amount), 0)::float8 AS total FROM payments p
       JOIN student_intakes s ON s.id = p.student_id
       LEFT JOIN groups g ON g.id = p.group_id ${where.sql}`,
      where.params,
    );
    return { ...result, totalAmount: sum.total as number };
  }

  /** `scope` — moliyachining filiali: to'lov shu filial guruhiga kiritilishi shart (to'lov guruh filialiga hisoblanadi). */
  async createPayment(dto: CreatePaymentDto, userId: number, scope?: number) {
    if (scope !== undefined) {
      if (scope === 0) throw new ForbiddenException('Sizga filial biriktirilmagan.');
      if (dto.groupId === undefined) throw new BadRequestException('Tölov guruhga kiritilishi kerak: tölov guruh filialiga hisoblanadi.');
      if ((await this.groupFilial(dto.groupId)) !== scope) throw new ForbiddenException('Bu guruh sizning filialingizga tegişli emas.');
    }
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

    const rows = await this.dataSource.query(
      `INSERT INTO payments (student_id, group_id, amount, method, paid_at, note, created_by, receipt_url)
       VALUES ($1, $2, $3, $4, COALESCE($5::date, current_date), $6, $7, $8)
       RETURNING id`,
      [
        dto.studentId,
        dto.groupId ?? null,
        dto.amount,
        dto.method ?? 'cash',
        dto.paidAt ?? null,
        dto.note?.trim() ?? '',
        userId,
        dto.receiptUrl || null,
      ],
    );
    await awardKpi(this.dataSource, { userId, ruleKey: 'payment_recorded', refType: 'payment', refId: rows[0].id, label: `Tölov: ${student.fullName}` });
    const [payment] = await this.dataSource.query(`${PAYMENT_SELECT} WHERE p.id = $1`, [rows[0].id]);
    await this.syncFilialPlanKpi(await this.groupFilial(dto.groupId), String(payment.paidAt).slice(0, 7));
    return payment;
  }

  async deletePayment(id: number) {
    const deleted = returnedRows(
      await this.dataSource.query(
        `DELETE FROM payments WHERE id = $1 RETURNING id, receipt_url, group_id AS "groupId", to_char(paid_at, 'YYYY-MM') AS period`,
        [id],
      ),
    );
    if (!deleted[0]) throw new NotFoundException('Tölov topilmadi.');
    await this.dataSource.query(`DELETE FROM kpi_entries WHERE rule_key = 'payment_recorded' AND ref_type = 'payment' AND ref_id = $1`, [String(id)]);
    const gone = deleted[0] as { receipt_url?: string; groupId?: number | null; period: string };
    await this.syncFilialPlanKpi(await this.groupFilial(gone.groupId), gone.period);
    await this.uploads.remove(gone.receipt_url);
    return { message: 'Tölov öçirildi.' };
  }

  // ---- Xarajatlar ----

  async listExpenses(
    from?: string,
    to?: string,
    filters: { q?: string; category?: string; filialId?: number; paging?: PageParams | null } = {},
  ) {
    const range = this.range(from, to);
    const where = new WhereBuilder()
      .add((p) => `e.spent_at >= ${p}::date`, range.from)
      .add((p) => `e.spent_at <= ${p}::date`, range.to)
      .add((p) => `e.category = ${p}`, filters.category)
      .add((p) => `e.filial_id = ${p}::int`, filters.filialId)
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

  /** Moliyachi xarajatni faqat o'z filialiga yozadi; superadmin filialni ixtiyoriy tanlaydi. */
  async createExpense(dto: CreateExpenseDto, userId: number, scope?: number) {
    if (scope === 0) throw new ForbiddenException('Sizga filial biriktirilmagan.');
    const filialId = scope ?? dto.filialId ?? null;
    if (filialId !== null) {
      const [filial] = await this.dataSource.query(`SELECT id FROM filials WHERE id = $1`, [filialId]);
      if (!filial) throw new BadRequestException('Tanlangan filial topilmadi.');
    }
    const rows = await this.dataSource.query(
      `INSERT INTO expenses (category, amount, spent_at, note, created_by, receipt_url, filial_id)
       VALUES ($1, $2, COALESCE($3::date, current_date), $4, $5, $6, $7) RETURNING id`,
      [dto.category.trim(), dto.amount, dto.spentAt ?? null, dto.note?.trim() ?? '', userId, dto.receiptUrl || null, filialId],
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
  async firstMonthPending() {
    const rows: {
      groupId: number; studentId: string; fullName: string; groupName: string; subject: string; monthlyFee: number;
      joinedAt: string; firstLessonAt: string | null; schedule: { day_of_week: number }[] | null;
    }[] = await this.dataSource.query(
      `SELECT m.group_id AS "groupId", m.student_id AS "studentId", s.full_name AS "fullName", g.name AS "groupName", g.subject,
              g.monthly_fee::float8 AS "monthlyFee", (m.joined_at AT TIME ZONE 'Asia/Tashkent')::date::text AS "joinedAt", g.schedule,
              (SELECT min(l.lesson_date)::text
                 FROM lesson_plans l
                 JOIN school_groups sg ON sg.id = l.group_id AND sg.admin_group_id = m.group_id
                 JOIN school_students ss ON ss.group_id = sg.id AND ss.intake_id = m.student_id
                 JOIN lesson_journal_entries e ON e.lesson_id = l.id AND e.student_id = ss.id) AS "firstLessonAt"
       FROM group_members m
       JOIN groups g ON g.id = m.group_id
       JOIN student_intakes s ON s.id = m.student_id
       WHERE g.is_active AND g.monthly_fee > 0 AND m.first_month_fee IS NULL AND m.joined_at > now() - interval '90 days'
       ORDER BY m.joined_at DESC, s.full_name`,
    );
    return rows.map(({ schedule, ...row }) => {
      const startDate = row.firstLessonAt ?? row.joinedAt;
      const suggestion = suggestFirstMonthFee({ monthlyFee: row.monthlyFee, startDate, weekdays: (schedule ?? []).map((slot) => Number(slot.day_of_week) % 7) });
      return { ...row, startDate, suggestion };
    });
  }

  async setFirstMonthFee(studentId: string, groupId: number, amount: number, userId: number) {
    const [member] = await this.dataSource.query(
      `SELECT g.monthly_fee::float8 AS "monthlyFee" FROM group_members m JOIN groups g ON g.id = m.group_id WHERE m.group_id = $1 AND m.student_id = $2`,
      [groupId, studentId],
    );
    if (!member) throw new NotFoundException('Öquvçi bu guruhda topilmadi.');
    if (!Number.isFinite(amount) || amount < 0 || amount > member.monthlyFee) {
      throw new BadRequestException(`Birinçi oy summasi 0 dan oylik narxgaça (${member.monthlyFee}) bölişi kerak.`);
    }
    await this.dataSource.query(
      `UPDATE group_members SET first_month_fee = $3, first_month_by = $4, first_month_at = now() WHERE group_id = $1 AND student_id = $2`,
      [groupId, studentId, amount, userId],
    );
    await awardKpi(this.dataSource, { userId, ruleKey: 'first_month_set', refType: 'first_month', refId: `${groupId}:${studentId}`, label: `Birinçi oy: ${amount}` });
    return { studentId, groupId, firstMonthFee: amount };
  }

  async debts(groupId?: number, filters: { q?: string; filialId?: number; paging?: PageParams | null } = {}) {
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
         SELECT m.student_id, g.id AS group_id, g.name, g.monthly_fee, m.first_month_fee,
                GREATEST(
                  (extract(year FROM current_date)::int * 12 + extract(month FROM current_date)::int)
                  - (extract(year FROM m.joined_at)::int * 12 + extract(month FROM m.joined_at)::int) + 1,
                  0
                ) AS months
         FROM group_members m
         JOIN groups g ON g.id = m.group_id
         WHERE g.is_active AND g.monthly_fee > 0
           AND ($1::int IS NULL OR g.id = $1::int)
           AND ($2::int IS NULL OR g.filial_id = $2::int)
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
           AND ($2::int IS NULL OR p.group_id IS NULL OR pg.filial_id = $2::int)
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
      [groupId ?? null, filters.filialId ?? null],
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
  async reportData(from?: string, to?: string, filialId?: number) {
    const range = this.range(from, to);
    if (range.from > range.to) throw new BadRequestException('Boşlaniş sanasi tugaş sanasidan keyin bölişi mumkin emas.');
    const MAX_ROWS = 20_000;
    const payments: ReportPayment[] = await this.dataSource.query(
      `${PAYMENT_SELECT} WHERE p.paid_at >= $1::date AND p.paid_at <= $2::date AND ($3::int IS NULL OR g.filial_id = $3::int)
       ORDER BY p.paid_at, p.id LIMIT ${MAX_ROWS + 1}`,
      [range.from, range.to, filialId ?? null],
    );
    const expenses: ReportExpense[] = await this.dataSource.query(
      `${EXPENSE_SELECT} WHERE e.spent_at >= $1::date AND e.spent_at <= $2::date AND ($3::int IS NULL OR e.filial_id = $3::int)
       ORDER BY e.spent_at, e.id LIMIT ${MAX_ROWS + 1}`,
      [range.from, range.to, filialId ?? null],
    );
    const debts = (await this.debts(undefined, { filialId })) as { items: ReportDebt[]; totals: { students: number; debt: number } };
    const summary = await this.summary(12, filialId);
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
  async summary(months: number, filialId?: number) {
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
         COALESCE((SELECT SUM(p.amount) FROM payments p LEFT JOIN groups g ON g.id = p.group_id
                   WHERE date_trunc('month', p.paid_at) = m
                     AND ($2::int IS NULL OR g.filial_id = $2::int)), 0)::float8 AS income,
         COALESCE((SELECT SUM(e.amount) FROM expenses e
                   WHERE date_trunc('month', e.spent_at) = m
                     AND ($2::int IS NULL OR e.filial_id = $2::int)), 0)::float8 AS expenses,
         -- Kitob buyurtmalari filialga bog'lanmagan: filial doirasida hisobga olinmaydi.
         CASE WHEN $2::int IS NOT NULL THEN 0 ELSE COALESCE((SELECT SUM(paid_amount) FROM book_orders
                   WHERE status <> 'cancelled'
                     AND date_trunc('month', created_at) = m), 0) END::float8 AS "bookSpend"
       FROM months ORDER BY m`,
      [months, filialId ?? null],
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
