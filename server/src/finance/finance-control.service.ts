import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { FilialScope } from '../filials/filial-scope.js';
import { returnedRows } from '../common/returned-rows.js';
import { clearRepayment, loanDueByUser, recordRepayment } from './credit-ledger.js';
import { deduction } from './credit-logic.js';
import { TeacherPayrollService } from './teacher-payroll.service.js';
import { ProjectsService } from '../projects/projects.service.js';
import { handoverTargets } from './cash-chain.js';
import { elapsedRatio, fineItems, monthParts } from './my-month-logic.js';

export type Actor = { userId: number; role: string };
const ADMIN_ROLES = ['superadmin', 'chief_accountant'];
const COVER_ADMINS = ['superadmin', 'chief_accountant', 'head_manager'];
/** Oylik varaqasi va berish ro'yxatidan chiqariladigan rollar (filial hisobi, planshet va h.k.). */
const NO_PAY_ROLES = ['superadmin', 'support', 'tablet', 'branch', 'student', 'publisher', 'yurist'];
/** "Darslar uchun" faqat dars o'tadigan rollarda bo'ladi. */
const LESSON_ROLES = ['teacher', 'support_teacher'];
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const tashkentToday = (now = new Date()) => now.toLocaleDateString('sv-SE', { timeZone: 'Asia/Tashkent' });
const round = (n: number) => Math.round(n * 100) / 100;

export type CashRow = {
  userId: number; fullName: string; role: string; filialName: string | null;
  cashIn: number; received: number; handedOut: number; inTransit: number; paidOut: number; expenses: number; balance: number;
};

/**
 * Pul nazorati: o'rniga ishlash, naqd pul topshirish daftari va oylik/avans berish.
 * Kassa qoldig'i = olingan naqd to'lovlar + qabul qilingan topshiriqlar − topshirilgan (yo'ldagi ham) − naqd berilgan oylik − naqd xarajat.
 */
@Injectable()
export class FinanceControlService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly teacherPayroll: TeacherPayrollService,
    private readonly projects: ProjectsService,
  ) {}

  // ---- O'rniga ishlash ----

  async listCovers(scope: FilialScope) {
    return this.dataSource.query(
      `SELECT c.id, c.role, c.filial_id AS "filialId", f.name AS "filialName", c.absent_user_id AS "absentUserId", a.full_name AS "absentName",
              c.cover_user_id AS "coverUserId", v.full_name AS "coverName", to_char(c.date_from, 'YYYY-MM-DD') AS "dateFrom",
              to_char(c.date_to, 'YYYY-MM-DD') AS "dateTo", c.reason, cb.full_name AS "createdByName", c.created_at AS "createdAt",
              ((now() AT TIME ZONE 'Asia/Tashkent')::date BETWEEN c.date_from AND c.date_to) AS active
         FROM owner_covers c
         JOIN users a ON a.id = c.absent_user_id JOIN users v ON v.id = c.cover_user_id
         LEFT JOIN users cb ON cb.id = c.created_by LEFT JOIN filials f ON f.id = c.filial_id
        WHERE c.cancelled_at IS NULL AND c.date_to >= (now() AT TIME ZONE 'Asia/Tashkent')::date
          AND (c.filial_id IS NULL OR c.filial_id = ANY($1::int[]))
        ORDER BY c.date_from, c.id`,
      [scope.ids],
    );
  }

  /** Hamkasblar: shu filialdagi bir xil roldagi faol xodimlar (o'rniga ishlash uchun tanlash). */
  async colleagues(actor: Actor, scope: FilialScope) {
    const roles = actor.role === 'manager' || actor.role === 'accountant' ? [actor.role] : ['manager', 'accountant'];
    return this.dataSource.query(
      `SELECT u.id, u.full_name AS "fullName", u.role, u.filial_id AS "filialId", f.name AS "filialName"
         FROM users u LEFT JOIN filials f ON f.id = u.filial_id
        WHERE u.is_active AND u.role = ANY($1::text[]) AND u.filial_id = ANY($2::int[]) AND u.id <> $3
        ORDER BY f.name, u.full_name`,
      [roles, scope.ids, actor.userId],
    );
  }

  async createCover(dto: { absentUserId: number; coverUserId?: number; dateFrom: string; dateTo: string; reason?: string }, actor: Actor, scope: FilialScope) {
    if (!DATE.test(dto.dateFrom) || !DATE.test(dto.dateTo) || dto.dateTo < dto.dateFrom) throw new BadRequestException('Sanalar notöğri');
    if (dto.dateTo < tashkentToday()) throw new BadRequestException('Ötib ketgan kunlarga o‘rniga işlaş belgilanmaydi');
    const days = Math.round((Date.parse(`${dto.dateTo}T00:00:00Z`) - Date.parse(`${dto.dateFrom}T00:00:00Z`)) / 86_400_000) + 1;
    if (days > 31) throw new BadRequestException('Bir marta ko‘pi bilan 31 kunga belgilanadi');
    const admin = COVER_ADMINS.includes(actor.role);
    const coverId = admin ? dto.coverUserId : actor.userId;
    if (!coverId) throw new BadRequestException('Kim o‘rniga işlashini tanlang');
    const people: { id: number; role: string; filialId: number | null }[] = await this.dataSource.query(
      `SELECT id, role, filial_id AS "filialId" FROM users WHERE id = ANY($1::int[]) AND is_active`, [[dto.absentUserId, coverId]]);
    const absent = people.find((p) => p.id === dto.absentUserId);
    const cover = people.find((p) => p.id === coverId);
    if (!absent || !cover || absent.id === cover.id) throw new BadRequestException('Xodim topilmadi');
    if (!['manager', 'accountant'].includes(absent.role) || absent.role !== cover.role) throw new BadRequestException('Faqat bir xil roldagi hamkasb (menejer yoki moliyaçi) o‘rniga işlay oladi');
    if (absent.filialId === null || absent.filialId !== cover.filialId || !scope.ids.includes(absent.filialId)) throw new BadRequestException('Ikkalasi bir filialdan bölişi kerak');
    const overlap = await this.dataSource.query(
      `SELECT 1 FROM owner_covers WHERE absent_user_id = $1 AND cancelled_at IS NULL AND date_from <= $3 AND date_to >= $2 LIMIT 1`,
      [absent.id, dto.dateFrom, dto.dateTo]);
    if (overlap.length) throw new ConflictException('Bu kunlarga bu xodim o‘rniga işlaş allaqachon belgilangan');
    const [row] = await this.dataSource.query(
      `INSERT INTO owner_covers (role, filial_id, absent_user_id, cover_user_id, date_from, date_to, reason, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [absent.role, absent.filialId, absent.id, cover.id, dto.dateFrom, dto.dateTo, dto.reason?.trim() || null, actor.userId]);
    return { id: row.id as number };
  }

  async cancelCover(id: number, actor: Actor) {
    const rows = returnedRows(await this.dataSource.query(
      `UPDATE owner_covers SET cancelled_at = now()
        WHERE id = $1 AND cancelled_at IS NULL AND ($3::boolean OR created_by = $2 OR cover_user_id = $2) RETURNING id`,
      [id, actor.userId, COVER_ADMINS.includes(actor.role)]));
    if (!rows.length) throw new NotFoundException('Yozuv topilmadi');
    return { id };
  }

  // ---- Kassa ----

  private async cashRows(where: string, params: unknown[]): Promise<CashRow[]> {
    const rows = await this.dataSource.query(
      `WITH s AS (SELECT start_date FROM cash_settings WHERE id = 1),
       inc AS (SELECT p.created_by AS uid, sum(p.amount) AS a FROM payments p, s WHERE p.method = 'cash' AND p.paid_at >= s.start_date GROUP BY 1),
       exp AS (SELECT e.created_by AS uid, sum(e.amount) AS a FROM expenses e, s WHERE e.method = 'cash' AND e.spent_at >= s.start_date GROUP BY 1),
       hout AS (SELECT from_user_id AS uid, sum(amount) FILTER (WHERE status = 'confirmed') AS conf, sum(amount) FILTER (WHERE status = 'pending') AS pend
                  FROM cash_handovers GROUP BY 1),
       hin AS (SELECT to_user_id AS uid, sum(amount) FILTER (WHERE status = 'confirmed') AS a FROM cash_handovers GROUP BY 1),
       pout AS (SELECT uid, sum(a) AS a FROM (
                    SELECT paid_by AS uid, amount AS a FROM salary_payouts WHERE method = 'cash' AND cancelled_at IS NULL
                    UNION ALL SELECT disbursed_by, amount FROM credit_loans WHERE disbursed_method = 'cash' AND status IN ('active', 'paid')
                    UNION ALL SELECT paid_by, amount FROM sales_partner_rewards WHERE method = 'cash' AND paid_at IS NOT NULL) x GROUP BY 1)
       SELECT u.id AS "userId", u.full_name AS "fullName", u.role, f.name AS "filialName",
              COALESCE(inc.a, 0)::float8 AS "cashIn", COALESCE(hin.a, 0)::float8 AS received, COALESCE(hout.conf, 0)::float8 AS "handedOut",
              COALESCE(hout.pend, 0)::float8 AS "inTransit", COALESCE(pout.a, 0)::float8 AS "paidOut", COALESCE(exp.a, 0)::float8 AS expenses
         FROM users u LEFT JOIN filials f ON f.id = u.filial_id
         LEFT JOIN inc ON inc.uid = u.id LEFT JOIN exp ON exp.uid = u.id LEFT JOIN hout ON hout.uid = u.id
         LEFT JOIN hin ON hin.uid = u.id LEFT JOIN pout ON pout.uid = u.id
        WHERE ${where}
        ORDER BY f.name NULLS FIRST, u.full_name`,
      params,
    );
    return (rows as Omit<CashRow, 'balance'>[]).map((r) => ({
      ...r, balance: round(r.cashIn + r.received - r.handedOut - r.inTransit - r.paidOut - r.expenses),
    }));
  }

  async cashOf(userId: number): Promise<CashRow> {
    const [row] = await this.cashRows('u.id = $1', [userId]);
    if (!row) throw new NotFoundException('Foydalanuvçi topilmadi');
    return row;
  }

  /** O'z kassasi: qoldiq, topshiriqlar va oxirgi harakatlar. */
  async myCash(userId: number) {
    const cash = await this.cashOf(userId);
    const [settings] = await this.dataSource.query(`SELECT to_char(start_date, 'YYYY-MM-DD') AS "startDate" FROM cash_settings WHERE id = 1`);
    const handovers = await this.handoverList('h.from_user_id = $1 OR h.to_user_id = $1', [userId], 50);
    const targets = await this.handoverTargetsFor(userId);
    const recipients = await this.dataSource.query(
      `SELECT id, full_name AS "fullName", role FROM users WHERE is_active AND role = ANY($2::text[]) AND id <> $1
          AND (role <> 'chief_accountant' OR filial_id IS NULL OR filial_id IS NOT DISTINCT FROM (SELECT filial_id FROM users WHERE id = $1)) ORDER BY role, full_name`, [userId, targets]);
    const [cover] = await this.dataSource.query(
      `SELECT count(*)::int AS n FROM owner_covers WHERE cover_user_id = $1 AND cancelled_at IS NULL
          AND (now() AT TIME ZONE 'Asia/Tashkent')::date BETWEEN date_from AND date_to`, [userId]);
    return { cash, startDate: settings?.startDate ?? null, handovers, recipients, coveringNow: cover?.n ?? 0 };
  }

  private handoverList(where: string, params: unknown[], limit = 300) {
    return this.dataSource.query(
      `SELECT h.id, h.amount::float8 AS amount, h.note, h.status, h.created_at AS "createdAt", h.decided_at AS "decidedAt", h.decision_note AS "decisionNote",
              h.from_user_id AS "fromUserId", fu.full_name AS "fromName", fu.role AS "fromRole", h.to_user_id AS "toUserId", tu.full_name AS "toName",
              f.name AS "filialName", du.full_name AS "decidedByName"
         FROM cash_handovers h JOIN users fu ON fu.id = h.from_user_id JOIN users tu ON tu.id = h.to_user_id
         LEFT JOIN users du ON du.id = h.decided_by LEFT JOIN filials f ON f.id = h.filial_id
        WHERE ${where} ORDER BY (h.status = 'pending') DESC, h.created_at DESC LIMIT ${limit}`,
      params,
    );
  }

  /** Kimga pul topshirish mumkin: kassa zanjiri bo'yicha (cash-chain.ts). */
  private async handoverTargetsFor(userId: number) {
    const [row] = await this.dataSource.query(
      `SELECT u.role, EXISTS (SELECT 1 FROM users c WHERE c.role = 'chief_accountant' AND c.is_active AND c.id <> u.id AND (c.filial_id IS NULL OR c.filial_id IS NOT DISTINCT FROM u.filial_id)) AS "hasChief"
         FROM users u WHERE u.id = $1`, [userId]);
    return handoverTargets(row?.role ?? '', Boolean(row?.hasChief));
  }

  async createHandover(userId: number, dto: { toUserId: number; amount: number; note?: string }) {
    if (!(dto.amount > 0)) throw new BadRequestException('Summa notöğri');
    const targets = await this.handoverTargetsFor(userId);
    const [to] = await this.dataSource.query(`SELECT id FROM users WHERE id = $1 AND is_active AND role = ANY($2::text[])
        AND (role <> 'chief_accountant' OR filial_id IS NULL OR filial_id IS NOT DISTINCT FROM (SELECT filial_id FROM users WHERE id = $3))`, [dto.toUserId, targets, userId]);
    if (!to || to.id === userId) {
      throw new BadRequestException(targets[0] === 'chief_accountant' ? 'Pulni faqat bosh moliyaçiga topşirasiz' : 'Pulni faqat Yoshulliga topşirasiz');
    }
    const cash = await this.cashOf(userId);
    if (dto.amount > cash.balance + 0.001) {
      throw new BadRequestException(`Kassangizda ${cash.balance.toLocaleString('ru-RU')} söm bor: undan ko‘p topshirib bölmaydi`);
    }
    const [from] = await this.dataSource.query(`SELECT filial_id AS "filialId" FROM users WHERE id = $1`, [userId]);
    const [row] = await this.dataSource.query(
      `INSERT INTO cash_handovers (filial_id, from_user_id, to_user_id, amount, note) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [from?.filialId ?? null, userId, dto.toUserId, dto.amount, dto.note?.trim() || null]);
    return { id: row.id as number };
  }

  /** Qabul qiluvchi (yoki superadmin) pulni qo'liga olganini tasdiqlaydi yoki rad etadi (pul topshiruvchi kassasiga qaytadi). */
  async decideHandover(id: number, actor: Actor, decision: 'confirmed' | 'rejected', note?: string) {
    const rows = returnedRows(await this.dataSource.query(
      `UPDATE cash_handovers SET status = $2, decided_at = now(), decided_by = $3, decision_note = $4
        WHERE id = $1 AND status = 'pending' AND (to_user_id = $3 OR $5::boolean) RETURNING id`,
      [id, decision, actor.userId, note?.trim() || null, actor.role === 'superadmin']));
    if (!rows.length) throw new NotFoundException('Topshiriq topilmadi yoki allaqachon körib çiqilgan');
    return { id, status: decision };
  }

  /** Nazorat (bosh moliyachi, superadmin): har kimning kassasi, yo'ldagi pul va topshiriqlar tarixi. */
  /** Tanlangan kunlardagi kassa harakati (qoldiq emas): naqd kirim, naqd xarajat, berilgan oylik/avans/kredit/mukofot, topshirilgan pul. */
  private async cashPeriod(from: string, to: string, scope: FilialScope) {
    const [row] = await this.dataSource.query(
      `WITH u AS (SELECT id FROM users WHERE filial_id = ANY($3::int[]) OR ($4::boolean AND filial_id IS NULL))
       SELECT
         COALESCE((SELECT sum(amount) FROM payments WHERE method = 'cash' AND paid_at BETWEEN $1::date AND $2::date AND created_by IN (SELECT id FROM u)), 0)::float8 AS "cashIn",
         COALESCE((SELECT sum(amount) FROM expenses WHERE method = 'cash' AND spent_at BETWEEN $1::date AND $2::date AND created_by IN (SELECT id FROM u)), 0)::float8 AS expenses,
         COALESCE((SELECT sum(amount) FROM salary_payouts WHERE method = 'cash' AND cancelled_at IS NULL
                     AND (created_at AT TIME ZONE 'Asia/Tashkent')::date BETWEEN $1::date AND $2::date AND paid_by IN (SELECT id FROM u)), 0)::float8 AS salaries,
         COALESCE((SELECT sum(amount) FROM cash_handovers WHERE status = 'confirmed'
                     AND (created_at AT TIME ZONE 'Asia/Tashkent')::date BETWEEN $1::date AND $2::date AND from_user_id IN (SELECT id FROM u)), 0)::float8 AS "handedOver"`,
      [from, to, scope.ids, scope.all]);
    return { from, to, cashIn: round(row.cashIn), expenses: round(row.expenses), salaries: round(row.salaries), handedOver: round(row.handedOver) };
  }

  async cashOverview(scope: FilialScope, fromInput?: string, toInput?: string) {
    const iso = /^\d{4}-\d{2}-\d{2}$/;
    const today = tashkentToday();
    const to = iso.test(toInput ?? '') ? (toInput as string) : today;
    const from = iso.test(fromInput ?? '') ? (fromInput as string) : `${to.slice(0, 7)}-01`;
    if (from > to) throw new BadRequestException('Boşlaniş sanasi tugaş sanasidan keyin bölişi mumkin emas.');
    const people = await this.cashRows(
      `u.is_active AND (u.filial_id = ANY($1::int[]) OR ($2::boolean AND u.filial_id IS NULL))
         AND (u.role IN ('accountant', 'chief_accountant') OR COALESCE(inc.a, 0) + COALESCE(hin.a, 0) + COALESCE(hout.conf, 0) + COALESCE(hout.pend, 0) + COALESCE(pout.a, 0) + COALESCE(exp.a, 0) > 0)`,
      [scope.ids, scope.all]);
    const handovers = await this.handoverList(
      `(h.filial_id IS NULL OR h.filial_id = ANY($1::int[])) AND (h.status = 'pending' OR (h.created_at AT TIME ZONE 'Asia/Tashkent')::date BETWEEN $2::date AND $3::date)`,
      [scope.ids, from, to]);
    const period = await this.cashPeriod(from, to, scope);
    const [settings] = await this.dataSource.query(`SELECT to_char(start_date, 'YYYY-MM-DD') AS "startDate" FROM cash_settings WHERE id = 1`);
    const total = (key: keyof CashRow) => round(people.reduce((s, p) => s + (p[key] as number), 0));
    return {
      startDate: settings?.startDate ?? null, people, handovers, period,
      totals: { balance: total('balance'), inTransit: total('inTransit'), cashIn: total('cashIn'), paidOut: total('paidOut') },
    };
  }

  // ---- Oylik berish huquqi ----

  async payoutRights(scope: FilialScope) {
    return this.dataSource.query(
      `SELECT u.id, u.full_name AS "fullName", u.filial_id AS "filialId", f.name AS "filialName", u.can_pay_salary AS "canPay"
         FROM users u LEFT JOIN filials f ON f.id = u.filial_id
        WHERE u.is_active AND u.role = 'accountant' AND u.filial_id = ANY($1::int[]) ORDER BY f.name, u.full_name`,
      [scope.ids]);
  }

  /** Filialda faqat bitta moliyachi oylik va avans bera oladi: yoqilsa, shu filialdagi boshqalarida o'chadi. */
  async setPayoutRight(userId: number, enabled: boolean, scope: FilialScope) {
    const [user] = await this.dataSource.query(
      `SELECT id, filial_id AS "filialId" FROM users WHERE id = $1 AND is_active AND role = 'accountant' AND filial_id = ANY($2::int[])`, [userId, scope.ids]);
    if (!user) throw new NotFoundException('Moliyaçi topilmadi');
    if (enabled) await this.dataSource.query(`UPDATE users SET can_pay_salary = false WHERE role = 'accountant' AND filial_id = $1 AND id <> $2`, [user.filialId, userId]);
    await this.dataSource.query(`UPDATE users SET can_pay_salary = $2 WHERE id = $1`, [userId, enabled]);
    return { id: userId, canPay: enabled };
  }

  async canPay(actor: Actor): Promise<boolean> {
    if (ADMIN_ROLES.includes(actor.role)) return true;
    if (actor.role !== 'accountant') return false;
    const [row] = await this.dataSource.query(`SELECT can_pay_salary AS ok FROM users WHERE id = $1 AND is_active`, [actor.userId]);
    return !!row?.ok;
  }

  private async assertCanPay(actor: Actor) {
    if (!(await this.canPay(actor))) throw new ForbiddenException('Oylik va avans beriş huquqingiz yöq. Uni superadmin yoki bosh moliyaçi beradi.');
  }

  // ---- Oylik varaqasi va berish ----

  /**
   * Har xodim uchun oy varaqasi: oylik (HR hisobi bo'lsa jarimalar ayirilgan to'lanadigan summa, bo'lmasa belgilangan oylik)
   * + darslar uchun (o'qituvchi/support) + KPI = jami. Berilgan avans va oylik ayirilib qolgani chiqadi.
   */
  async payslips(monthInput: string | undefined, scope: FilialScope, onlyUserId?: number) {
    const month = MONTH.test(monthInput ?? '') ? (monthInput as string) : tashkentToday().slice(0, 7);
    const users: Array<{ userId: number; fullName: string; role: string; filialName: string | null; filialId: number | null; base: number; employeeId: number | null }> = await this.dataSource.query(
      `SELECT u.id AS "userId", u.full_name AS "fullName", u.role, f.name AS "filialName", u.filial_id AS "filialId", e.id AS "employeeId",
              COALESCE(CASE WHEN e.pay_type = 'monthly' AND e.pay_amount > 0 THEN e.pay_amount END, u.monthly_salary, 0)::float8 AS base
         FROM users u LEFT JOIN filials f ON f.id = u.filial_id LEFT JOIN employees e ON e.user_id = u.id
        WHERE u.is_active AND NOT (u.role = ANY($1::text[]))
          AND ($4::int IS NULL OR u.id = $4)
          AND (u.filial_id = ANY($2::int[]) OR ($3::boolean AND u.filial_id IS NULL))
        ORDER BY f.name NULLS FIRST, u.full_name`,
      [NO_PAY_ROLES, scope.ids, scope.all, onlyUserId ?? null]);
    const ids = users.map((u) => u.userId);
    if (!ids.length) return { month, items: [], totals: { total: 0, paid: 0, remaining: 0 } };
    const payrollRows: Array<{ userId: number; net: number; base: number; fines: number; status: string }> = await this.dataSource.query(
      `SELECT e.user_id AS "userId", r.net::float8 AS net, r.base::float8 AS base, r.status,
              (r.base + r.adjustments_total + COALESCE(r.attendance_bonus, 0) - r.net)::float8 AS fines
         FROM hr_payroll r JOIN employees e ON e.id = r.employee_id WHERE r.month = $1 AND e.user_id = ANY($2::int[])`, [month, ids]);
    const kpiRows: Array<{ userId: number; total: number }> = await this.dataSource.query(
      `SELECT user_id AS "userId", COALESCE(SUM(amount), 0)::float8 AS total FROM kpi_entries WHERE period = $1 AND user_id = ANY($2::int[]) GROUP BY 1`, [month, ids]);
    const paidRows: Array<{ userId: number; advance: number; salary: number }> = await this.dataSource.query(
      `SELECT user_id AS "userId", COALESCE(SUM(amount) FILTER (WHERE kind = 'advance'), 0)::float8 AS advance,
              COALESCE(SUM(amount) FILTER (WHERE kind = 'salary'), 0)::float8 AS salary
         FROM salary_payouts WHERE month = $1 AND cancelled_at IS NULL AND user_id = ANY($2::int[]) GROUP BY 1`, [month, ids]);
    const lessonPaidRows: Array<{ userId: number; amount: number }> = await this.dataSource.query(
      `SELECT user_id AS "userId", COALESCE(SUM(amount), 0)::float8 AS amount FROM teacher_pay_payouts WHERE period = $1 AND user_id = ANY($2::int[]) GROUP BY 1`, [month, ids]);
    const lessons = new Map<number, number>();
    try {
      const pay = await this.teacherPayroll.payroll(month, scope);
      for (const t of [...pay.teachers, ...pay.supports]) lessons.set(t.userId, (lessons.get(t.userId) ?? 0) + t.share);
    } catch { /* darslar hisobi bo'lmasa 0 */ }
    // 2+6 (davlat loyihasi) ulushi oddiy oylikka qo'shilmaydi: alohida ko'rsatiladi — hozir beriladigan va pul tushgach beriladigan.
    const project = new Map<number, { now: number; later: number }>();
    try {
      for (const t of await this.projects.teacherEarnings(scope, month)) project.set(t.teacherUserId, { now: round(Math.max(0, t.left)), later: round(t.later) });
    } catch { /* loyiha hisobi bo'lmasa ko'rsatilmaydi */ }
    const loanDue = await loanDueByUser(this.dataSource, month, ids);
    const [planRule] = await this.dataSource.query(`SELECT min_percent::float8 AS "minPercent" FROM kpi_rules WHERE key = 'accountant_plan' AND active`);
    const planMin = Number(planRule?.minPercent ?? 0);
    const by = <T extends { userId: number }>(rows: T[]) => new Map(rows.map((r) => [r.userId, r]));
    const payroll = by(payrollRows); const kpi = by(kpiRows); const paid = by(paidRows); const lessonPaid = by(lessonPaidRows);
    const items = users.map((u) => {
      const p = payroll.get(u.userId);
      const salary = p ? p.net : u.base;
      const teaches = LESSON_ROLES.includes(u.role);
      const lessonPay = teaches ? round(lessons.get(u.userId) ?? 0) : 0;
      const kpiSum = kpi.get(u.userId)?.total ?? 0;
      const gross = round(salary + lessonPay + kpiSum);
      // Foizsiz kredit: oylik bo'lagi yalpi oylikdan ushlanadi (yetmagan qismi keyingi oyga o'tadi).
      const loan = round(deduction(loanDue.get(u.userId) ?? 0, gross));
      const total = round(gross - loan);
      const advance = paid.get(u.userId)?.advance ?? 0;
      const paidSalary = paid.get(u.userId)?.salary ?? 0;
      const paidLessons = lessonPaid.get(u.userId)?.amount ?? 0;
      const paidTotal = round(advance + paidSalary + paidLessons);
      return {
        userId: u.userId, fullName: u.fullName, role: u.role, filialName: u.filialName,
        base: p ? p.base : u.base, fines: p ? round(Math.max(0, p.fines)) : 0, payrollStatus: p?.status ?? null,
        salary: round(salary), lessonPay: teaches ? lessonPay : null, kpi: round(kpiSum), loan, total,
        kpiHint: u.role === 'accountant' && kpiSum <= 0 && planMin > 0 ? `Plan ${planMin}% ga yetmagan` : null,
        advance, paidSalary, paidLessons, paid: paidTotal, remaining: round(total - paidTotal),
        project: project.get(u.userId) ?? null,
      };
    }).filter((r) => onlyUserId || r.total > 0 || r.paid > 0 || r.loan > 0 || (r.project && r.project.now + r.project.later > 0));
    const sum = (key: 'total' | 'paid' | 'remaining') => round(items.reduce((s, r) => s + r[key], 0));
    return { month, items, totals: { total: sum('total'), paid: sum('paid'), remaining: sum('remaining') } };
  }

  private readonly mySummaryCache = new Map<number, { at: number; data: unknown }>();

  /**
   * Yuqori panel uchun xodimning joriy oy ko'rsatkichlari: oylik, darslar, KPI, jarimalar (HR + KPI'dan olib qo'yilgan),
   * kredit ushlanmasi, jami va qolgan summa. Oylik varaqasi bilan bir xil hisob; og'ir bo'lgani uchun 60 soniya keshlanadi.
   */
  async mySummary(userId: number, role: string) {
    if (NO_PAY_ROLES.includes(role)) return { applicable: false as const };
    const cached = this.mySummaryCache.get(userId);
    if (cached && Date.now() - cached.at < 60_000) return cached.data;
    const [user] = await this.dataSource.query(`SELECT filial_id AS "filialId", full_name AS "fullName", avatar_url AS "avatarUrl" FROM users WHERE id = $1`, [userId]);
    const filialId: number | null = user?.filialId ?? null;
    // Faqat shu xodimning o'z varaqasi: filialli xodim o'z filialida, filialsiz (markaziy) xodim filialsizlar ichida qidiriladi.
    const scope: FilialScope = { ids: filialId ? [filialId] : [], allowed: filialId ? [filialId] : [], all: filialId === null, writeId: filialId };
    const { month, items } = await this.payslips(undefined, scope, userId);
    const slip = items[0];
    if (!slip) return { applicable: false as const };
    const [penalty] = await this.dataSource.query(
      `SELECT COALESCE(-SUM(amount), 0)::float8 AS amount FROM kpi_entries WHERE user_id = $1 AND period = $2 AND ref_type = 'penalty'`, [userId, month]);
    const kpiPenalty = round(Math.max(0, penalty?.amount ?? 0));
    // Jarima sabablari: HR oylik varaqasining ustunlari, qo'lda yozilgan jarimalar va KPI dan olib qo'yilganlar.
    const [payrollRow] = await this.dataSource.query(
      `SELECT r.* FROM hr_payroll r JOIN employees e ON e.id = r.employee_id WHERE e.user_id = $1 AND r.month = $2 LIMIT 1`, [userId, month]);
    const numeric: Record<string, number> | null = payrollRow
      ? Object.fromEntries(Object.entries(payrollRow as Record<string, unknown>).map(([k, v]) => [k, Number(v) || 0])) : null;
    const adjustments: Array<{ kind: string; amount: number; note: string | null }> = payrollRow
      ? await this.dataSource.query(`SELECT kind, amount::float8 AS amount, note FROM hr_payroll_adjustments WHERE payroll_id = $1`, [payrollRow.id]) : [];
    const penalties: Array<{ label: string; amount: number }> = await this.dataSource.query(
      `SELECT COALESCE(label, 'sabab yozilmagan') AS label, (-amount)::float8 AS amount FROM kpi_entries
        WHERE user_id = $1 AND period = $2 AND ref_type = 'penalty' AND amount < 0 ORDER BY created_at`, [userId, month]);
    // Yuqori paneldagi undov uchun: shu rolda qaysi ish uchun qancha KPI bor (eng kattasi oldin).
    const kpiChances: Array<{ label: string; amount: number }> = await this.dataSource.query(
      `SELECT label, amount FROM kpi_rules
        WHERE active AND kind = 'auto' AND amount > 0 AND (role = $1 OR role = 'staff') ORDER BY amount DESC, sort LIMIT 3`, [role]);
    const deductionAdj = round(adjustments.filter((a) => a.kind === 'deduction').reduce((s, a) => s + a.amount, 0));
    const lessonPay = slip.lessonPay ?? 0;
    // Mukofot (qo'lda va davomat bonusi): oylik varaqasidagi base dan ortgan qismi.
    const bonusAdj = payrollRow ? round(Math.max(0, slip.salary - slip.base + slip.fines + deductionAdj)) : 0;
    // Amaldagi pul: oylikning shu kungacha o'tgan qismi (kalendar kunlari bo'yicha) + KPI − jarima − avans.
    const today = tashkentToday();
    const ratio = elapsedRatio(month, today);
    const [yy, mm] = month.split('-').map(Number);
    const monthDays = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
    const parts = monthParts({
      base: slip.base, lessonPay, salary: slip.salary, fines: slip.fines, kpi: slip.kpi, kpiPenalty,
      bonusAdj, deductionAdj, loan: slip.loan, advance: slip.advance, paid: slip.paid, remaining: slip.remaining,
    }, ratio);
    const data = {
      applicable: true as const, month,
      salary: slip.salary, lessonPay: slip.lessonPay,
      kpi: slip.kpi, kpiEarned: round(slip.kpi + kpiPenalty), kpiPenalty,
      fines: slip.fines, loan: slip.loan,
      total: slip.total, paid: slip.paid, remaining: slip.remaining,
      base: slip.base, bonus: bonusAdj, advance: slip.advance,
      parts: { pay: round(parts.pay), kpi: round(parts.kpi), fines: round(parts.fines), advance: round(parts.advance), other: round(parts.other), earned: round(parts.earned), current: round(parts.current) },
      days: { passed: Math.round(ratio * monthDays), total: monthDays },
      fullName: user?.fullName ?? '', avatarUrl: user?.avatarUrl ?? null, role,
      fineItems: fineItems(numeric, adjustments, penalties).map((f) => ({ label: f.label, amount: round(f.amount) })),
      kpiChances,
    };
    this.mySummaryCache.set(userId, { at: Date.now(), data });
    return data;
  }

  async listPayouts(monthInput: string | undefined, scope: FilialScope, userId?: number) {
    const month = MONTH.test(monthInput ?? '') ? (monthInput as string) : null;
    return this.dataSource.query(
      `SELECT p.id, p.user_id AS "userId", u.full_name AS "fullName", u.role, p.month, p.kind, p.amount::float8 AS amount, p.method, p.note,
              p.paid_by AS "paidBy", pb.full_name AS "paidByName", p.created_at AS "createdAt", p.cancelled_at AS "cancelledAt",
              cb.full_name AS "cancelledByName", p.cancel_reason AS "cancelReason", f.name AS "filialName"
         FROM salary_payouts p JOIN users u ON u.id = p.user_id JOIN users pb ON pb.id = p.paid_by
         LEFT JOIN users cb ON cb.id = p.cancelled_by LEFT JOIN filials f ON f.id = p.filial_id
        WHERE ($1::text IS NULL OR p.month = $1) AND ($4::int IS NULL OR p.user_id = $4)
          AND (p.filial_id = ANY($2::int[]) OR ($3::boolean AND p.filial_id IS NULL))
        ORDER BY p.created_at DESC LIMIT 500`,
      [month, scope.ids, scope.all, userId ?? null]);
  }

  async createPayout(actor: Actor, dto: { userId: number; month: string; kind: 'advance' | 'salary'; amount: number; method: 'cash' | 'card'; note?: string }, scope: FilialScope) {
    await this.assertCanPay(actor);
    if (!MONTH.test(dto.month)) throw new BadRequestException('Oy notöğri');
    if (!(dto.amount > 0)) throw new BadRequestException('Summa notöğri');
    const slip = (await this.payslips(dto.month, scope, dto.userId)).items[0];
    if (!slip) throw new NotFoundException('Xodim topilmadi yoki sizning filialingizda emas');
    if (dto.amount > slip.remaining + 0.001) {
      throw new BadRequestException(`Shu oy uçun ${slip.remaining.toLocaleString('ru-RU')} söm qolgan: undan ko‘p berib bölmaydi`);
    }
    if (dto.method === 'cash' && actor.role !== 'superadmin') {
      const cash = await this.cashOf(actor.userId);
      if (dto.amount > cash.balance + 0.001) throw new BadRequestException(`Kassangizda ${cash.balance.toLocaleString('ru-RU')} söm bor: naqd pul yetmaydi`);
    }
    const [user] = await this.dataSource.query(`SELECT filial_id AS "filialId" FROM users WHERE id = $1`, [dto.userId]);
    const [row] = await this.dataSource.query(
      `INSERT INTO salary_payouts (filial_id, user_id, month, kind, amount, method, note, paid_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [user?.filialId ?? null, dto.userId, dto.month, dto.kind, dto.amount, dto.method, dto.note?.trim() || null, actor.userId]);
    if (slip.loan > 0) await recordRepayment(this.dataSource, dto.userId, dto.month, slip.loan);
    return { id: row.id as number, remaining: round(slip.remaining - dto.amount) };
  }

  async cancelPayout(id: number, actor: Actor, reason: string) {
    if (!ADMIN_ROLES.includes(actor.role)) throw new ForbiddenException('Faqat superadmin yoki bosh moliyaçi bekor qiladi');
    if (!reason?.trim()) throw new BadRequestException('Bekor qiliş sababini yozing');
    const rows = returnedRows(await this.dataSource.query(
      `UPDATE salary_payouts SET cancelled_at = now(), cancelled_by = $2, cancel_reason = $3 WHERE id = $1 AND cancelled_at IS NULL RETURNING id`,
      [id, actor.userId, reason.trim()]));
    if (!rows.length) throw new NotFoundException('Yozuv topilmadi');
    // Shu oyda boshqa berilgan oylik qolmasa, kreditdan ushlanma ham bekor bo'ladi.
    const [gone] = await this.dataSource.query(`SELECT user_id AS "userId", month FROM salary_payouts WHERE id = $1`, [id]);
    if (gone) {
      const [left] = await this.dataSource.query(`SELECT 1 FROM salary_payouts WHERE user_id = $1 AND month = $2 AND cancelled_at IS NULL LIMIT 1`, [gone.userId, gone.month]);
      if (!left) await clearRepayment(this.dataSource, gone.userId, gone.month);
    }
    return { id };
  }
}
