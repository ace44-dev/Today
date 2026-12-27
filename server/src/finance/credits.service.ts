import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { returnedRows } from '../common/returned-rows.js';
import { userInScope } from '../filials/user-scope.js';
import type { FilialScope } from '../filials/filial-scope.js';
import {
  DEFAULT_SETTINGS, KPI_CREDIT_ROLES, MAX_INSTALLMENT_SHARE, NO_CREDIT_ROLES, addMonths, advanceCriteria, advanceLimit,
  eligibility, installmentPlan, minMonthsFor, type CreditSettings, type Criterion,
} from './credit-logic.js';

const tashkentToday = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tashkent' });
const money = (value: number) => `${new Intl.NumberFormat('ru-RU').format(value)} söm`;

export type CreditProfile = {
  userId: number;
  fullName: string;
  role: string;
  eligible: boolean;
  reasons: string[];
  criteria: Criterion[];
  basis: number;
  tenureMonths: number;
  limit: number;
  maxMonths: number;
  /** Berilgan summa uchun eng kam muddat tanlovlari uchun: 1 oylik bo'lak asosning shu ulushidan oshmasligi kerak. */
  maxInstallmentShare: number;
};

type Actor = { userId: number; role: string };
const LOAN_SELECT = `
  SELECT l.id, l.user_id AS "userId", u.full_name AS "fullName", u.role, f.name AS "filialName", l.amount::float8 AS amount, l.requested_amount::float8 AS "requestedAmount",
         l.months, l.first_month AS "firstMonth", l.reason, l.status, l.basis::float8 AS basis, l.limit_amount::float8 AS "limitAmount", l.snapshot,
         l.reviewed_at AS "reviewedAt", rb.full_name AS "reviewedByName", l.review_note AS "reviewNote",
         l.decided_at AS "decidedAt", db.full_name AS "decidedByName", l.decision_note AS "decisionNote",
         l.disbursed_at AS "disbursedAt", pb.full_name AS "disbursedByName", l.disbursed_method AS "disbursedMethod", l.closed_at AS "closedAt", l.created_at AS "createdAt",
         COALESCE((SELECT SUM(r.amount) FROM credit_repayments r WHERE r.loan_id = l.id), 0)::float8 AS repaid,
         COALESCE((SELECT json_agg(json_build_object('month', r.month, 'amount', r.amount::float8) ORDER BY r.month) FROM credit_repayments r WHERE r.loan_id = l.id), '[]'::json) AS repayments
    FROM credit_loans l
    JOIN users u ON u.id = l.user_id
    LEFT JOIN filials f ON f.id = u.filial_id
    LEFT JOIN users db ON db.id = l.decided_by
    LEFT JOIN users rb ON rb.id = l.reviewed_by
    LEFT JOIN users pb ON pb.id = l.disbursed_by`;

type SettingsRow = { disabledRoles: string[]; minTenureMonths: number; maxFineShare: number; minKpi: string | number; maxMonths: number; maxMultiplier: string | number };
/** So'rov holatlari: pul berilguncha "ochiq" hisoblanadi (bitta xodimda bittadan ortiq bo'lmaydi). */
const OPEN = `('pending', 'reviewed', 'approved', 'active')`;

/**
 * Avans / Qarz so'rovi (foizsiz): xodim so'raydi → Bosh moliyachi ko'rib chiqadi → Yoshulli tasdiqlaydi → moliyachi beradi,
 * oylikdan avtomatik ushlanadi (`credit-ledger.ts`).
 */
@Injectable()
export class CreditsService {
  constructor(private readonly dataSource: DataSource) {}

  // ---- Sozlamalar ----

  async getSettings(db: DataSource | EntityManager = this.dataSource): Promise<CreditSettings> {
    const [row]: SettingsRow[] = await db.query(
      `SELECT disabled_roles AS "disabledRoles", min_tenure_months AS "minTenureMonths", max_fine_share AS "maxFineShare", min_kpi AS "minKpi",
              max_months AS "maxMonths", max_multiplier AS "maxMultiplier" FROM credit_settings WHERE id = 1`);
    if (!row) return DEFAULT_SETTINGS;
    return { ...row, minKpi: Number(row.minKpi), maxMultiplier: Number(row.maxMultiplier) };
  }

  async updateSettings(dto: Partial<CreditSettings>, actor: Actor) {
    const current = await this.getSettings();
    const next: CreditSettings = {
      disabledRoles: dto.disabledRoles ?? current.disabledRoles,
      minTenureMonths: dto.minTenureMonths ?? current.minTenureMonths,
      maxFineShare: dto.maxFineShare ?? current.maxFineShare,
      minKpi: dto.minKpi ?? current.minKpi,
      maxMonths: dto.maxMonths ?? current.maxMonths,
      maxMultiplier: dto.maxMultiplier ?? current.maxMultiplier,
    };
    await this.dataSource.query(
      `UPDATE credit_settings SET disabled_roles = $1, min_tenure_months = $2, max_fine_share = $3, min_kpi = $4, max_months = $5, max_multiplier = $6, updated_at = now() WHERE id = 1`,
      [next.disabledRoles, next.minTenureMonths, next.maxFineShare, next.minKpi, next.maxMonths, next.maxMultiplier]);
    void actor;
    return next;
  }

  // ---- Ball va limit ----

  /** Xodimning mezonlari, eng ko'p summa va so'rov yubora olishi (sabablari bilan). */
  async profile(userId: number, settingsInput?: CreditSettings): Promise<CreditProfile> {
    const settings = settingsInput ?? (await this.getSettings());
    const [user] = await this.dataSource.query(
      `SELECT u.id, u.full_name AS "fullName", u.role, u.is_active AS active, u.created_at AS "createdAt", COALESCE(u.monthly_salary, 0)::float8 AS "userSalary",
              e.id AS "employeeId", e.hire_date AS "hireDate", e.status AS "employeeStatus",
              CASE WHEN e.pay_type = 'monthly' AND e.pay_amount > 0 THEN e.pay_amount::float8 END AS "employeeSalary"
         FROM users u LEFT JOIN employees e ON e.user_id = u.id WHERE u.id = $1`, [userId]);
    if (!user) throw new NotFoundException('Xodim topilmadi.');

    const today = tashkentToday();
    const month = today.slice(0, 7);
    const window = [addMonths(month, -3), addMonths(month, -2), addMonths(month, -1)];
    const start = user.hireDate ? new Date(user.hireDate) : new Date(user.createdAt);
    const tenureMonths = Math.max(0, Math.floor((Date.parse(`${today}T00:00:00Z`) - start.getTime()) / (86_400_000 * 30.4)));

    const base = user.employeeSalary ?? user.userSalary ?? 0;
    let basis = base;
    if (!(basis > 0)) {
      const [paid] = await this.dataSource.query(
        `SELECT (COALESCE((SELECT SUM(amount) FROM salary_payouts WHERE user_id = $1 AND month = ANY($2::text[]) AND cancelled_at IS NULL), 0)
               + COALESCE((SELECT SUM(amount) FROM teacher_pay_payouts WHERE user_id = $1 AND period = ANY($2::text[])), 0))::float8 AS total`, [userId, window]);
      basis = Math.round((paid?.total ?? 0) / 3);
    }

    let fines3m = 0;
    if (user.employeeId) {
      const [fines] = await this.dataSource.query(`SELECT COALESCE(SUM(amount), 0)::float8 AS total FROM hr_fines WHERE employee_id = $1 AND month = ANY($2::text[])`, [user.employeeId, window]);
      fines3m = fines.total;
    }
    let kpi3m: number | null = null;
    if (KPI_CREDIT_ROLES.includes(user.role)) {
      const [kpi] = await this.dataSource.query(`SELECT COALESCE(SUM(amount), 0)::float8 AS total FROM kpi_entries WHERE user_id = $1 AND period = ANY($2::text[])`, [userId, window]);
      kpi3m = kpi.total;
    }
    const criteria = advanceCriteria({ tenureMonths, fines3m, kpi3m, basis, settings });
    const [open] = await this.dataSource.query(`SELECT 1 FROM credit_loans WHERE user_id = $1 AND status IN ${OPEN} LIMIT 1`, [userId]);
    let { eligible, reasons } = eligibility({
      role: user.role, active: user.active && user.employeeStatus !== 'dismissed', settings, basis, criteria, openLoan: Boolean(open),
    });
    const limit = eligible ? advanceLimit(basis, settings.maxMultiplier) : 0;
    if (eligible && limit <= 0) { eligible = false; reasons = [...reasons, 'Eng köp summa juda kiçik.']; }
    return {
      userId, fullName: user.fullName, role: user.role, eligible, reasons, criteria, basis, tenureMonths, limit,
      maxMonths: settings.maxMonths, maxInstallmentShare: MAX_INSTALLMENT_SHARE,
    };
  }

  /** Superadmin uchun: filial xodimlarining mezonlari va eng ko'p summasi. */
  async profiles(scope: FilialScope) {
    const settings = await this.getSettings();
    const users: { id: number }[] = await this.dataSource.query(
      `SELECT u.id FROM users u WHERE u.is_active AND NOT (u.role = ANY($2::text[])) AND ${userInScope('u', '$1', scope)} ORDER BY u.full_name LIMIT 500`,
      [scope.ids, NO_CREDIT_ROLES]);
    const profiles: CreditProfile[] = [];
    for (const user of users) profiles.push(await this.profile(user.id, settings));
    return profiles;
  }

  // ---- So'rov va tasdiqlash ----

  async myOverview(userId: number) {
    const settings = await this.getSettings();
    const profile = await this.profile(userId, settings);
    const loans = await this.dataSource.query(`${LOAN_SELECT} WHERE l.user_id = $1 ORDER BY l.id DESC LIMIT 50`, [userId]);
    return { profile, loans: await this.withEvents(loans) };
  }

  async request(userId: number, dto: { amount: number; months: number; reason?: string }) {
    const settings = await this.getSettings();
    const profile = await this.profile(userId, settings);
    if (!profile.eligible) throw new ForbiddenException(profile.reasons[0] ?? 'Avans so‘rab bölmaydi.');
    if (dto.amount > profile.limit) throw new BadRequestException(`Eng köpi ${money(profile.limit)}: undan ko‘p so‘rab bölmaydi.`);
    if (dto.months > settings.maxMonths) throw new BadRequestException(`Muddat ${settings.maxMonths} oydan oshmasligi kerak.`);
    this.checkInstallment(dto.amount, dto.months, profile.basis, settings.maxMonths);
    const [user] = await this.dataSource.query(`SELECT filial_id AS "filialId" FROM users WHERE id = $1`, [userId]);
    try {
      const loan = await this.dataSource.transaction(async (db) => {
        const [row] = await db.query(
          `INSERT INTO credit_loans (user_id, filial_id, amount, requested_amount, months, reason, basis, limit_amount, snapshot)
           VALUES ($1, $2, $3, $3, $4, $5, $6, $7, $8) RETURNING id`,
          [userId, user?.filialId ?? null, dto.amount, dto.months, (dto.reason ?? '').trim(), profile.basis, profile.limit, JSON.stringify({ criteria: profile.criteria, tenureMonths: profile.tenureMonths })]);
        await this.event(db, row.id, userId, 'requested', `${money(dto.amount)}, ${dto.months} oy`);
        // 1-bosqich: Bosh moliyachi (markaziy, filiali yo'q). U yo'q bo'lsa — to'g'ridan-to'g'ri Yoshulliga.
        const hasChief = await this.hasChief(db);
        await db.query(
          `INSERT INTO user_notifications (user_id, kind, title, body)
           SELECT u.id, 'credit', $1, $2 FROM users u WHERE u.is_active AND u.role = $3 AND u.filial_id IS NULL`,
          [`Yangi avans / qarz so‘rovi: ${profile.fullName}`, `${money(dto.amount)}, ${dto.months} oy. «Avans / Qarz so‘rovlari» bölimida ko‘ring.`, hasChief ? 'chief_accountant' : 'superadmin']);
        return row;
      });
      return this.one(loan.id);
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ConflictException('Sizda tugallanmagan avans yoki so‘rov bor.');
      throw error;
    }
  }

  private checkInstallment(amount: number, months: number, basis: number, maxMonths: number) {
    if (installmentPlan(amount, months)[0] > basis * MAX_INSTALLMENT_SHARE) {
      const min = minMonthsFor(amount, basis, maxMonths);
      throw new BadRequestException(min
        ? `Oylik ushlanma oyligingizning yarmidan oshmasligi kerak: kamida ${min} oy tanlang.`
        : 'Bu summa uçun oylik ushlanma oyligingizning yarmidan oshadi: summani kamaytiring.');
    }
  }

  async list(scope: FilialScope, status?: string) {
    const rows = await this.dataSource.query(
      `${LOAN_SELECT} WHERE ($2::text IS NULL OR l.status = $2) AND ${userInScope('u', '$1', scope)} ORDER BY l.id DESC LIMIT 300`, [scope.ids, status || null]);
    return this.withEvents(rows);
  }

  /** So'rov egasi shu filial doirasidami (boshqa filial xodimining so'roviga tegib bo'lmaydi). */
  async assertInScope(id: number, scope: FilialScope) {
    const [row] = await this.dataSource.query(
      `SELECT 1 FROM credit_loans l JOIN users u ON u.id = l.user_id WHERE l.id = $2 AND ${userInScope('u', '$1', scope)}`, [scope.ids, id]);
    if (!row) throw new NotFoundException('So‘rov topilmadi.');
  }

  private async one(id: number) {
    const [row] = await this.dataSource.query(`${LOAN_SELECT} WHERE l.id = $1`, [id]);
    if (!row) throw new NotFoundException('So‘rov topilmadi.');
    return (await this.withEvents([row]))[0];
  }

  private async withEvents(rows: { id: number }[]) {
    if (!rows.length) return rows;
    const events: { loanId: number; action: string; note: string | null; at: string; actorName: string | null }[] = await this.dataSource.query(
      `SELECT e.loan_id AS "loanId", e.action, e.note, e.at, u.full_name AS "actorName" FROM credit_events e LEFT JOIN users u ON u.id = e.actor_id
        WHERE e.loan_id = ANY($1::int[]) ORDER BY e.at, e.id`, [rows.map((row) => row.id)]);
    return rows.map((row) => ({ ...row, events: events.filter((event) => event.loanId === row.id) }));
  }

  private event(db: EntityManager, loanId: number, actorId: number | null, action: string, note?: string) {
    return db.query(`INSERT INTO credit_events (loan_id, actor_id, action, note) VALUES ($1, $2, $3, $4)`, [loanId, actorId, action, note ?? null]);
  }

  private notify(db: EntityManager, userId: number, title: string, body: string) {
    return db.query(`INSERT INTO user_notifications (user_id, kind, title, body) VALUES ($1, 'credit', $2, $3)`, [userId, title, body]);
  }

  private async hasChief(db: DataSource | EntityManager = this.dataSource) {
    const [row] = await db.query(`SELECT 1 FROM users WHERE is_active AND role = 'chief_accountant' AND filial_id IS NULL LIMIT 1`);
    return Boolean(row);
  }

  /** 1-bosqich: Bosh moliyachi ma'qullaydi (Yoshulliga o'tadi) yoki rad etadi. */
  async review(id: number, actor: Actor, dto: { decision: 'approved' | 'rejected'; note?: string }) {
    const note = (dto.note ?? '').trim();
    if (dto.decision === 'rejected' && note.length < 3) throw new BadRequestException('Rad etiş sababini yozing.');
    await this.dataSource.transaction(async (db) => {
      const [loan] = await db.query(`SELECT id, user_id AS "userId", amount::float8 AS amount, months, status FROM credit_loans WHERE id = $1 FOR UPDATE`, [id]);
      if (!loan) throw new NotFoundException('So‘rov topilmadi.');
      if (loan.status !== 'pending') throw new ConflictException('So‘rov allaqachon ko‘rib chiqilgan.');
      const status = dto.decision === 'approved' ? 'reviewed' : 'rejected';
      await db.query(
        `UPDATE credit_loans SET status = $2::varchar, reviewed_by = $3::int, reviewed_at = now(), review_note = $4::text,
                decided_by = CASE WHEN $2::text = 'rejected' THEN $3::int ELSE decided_by END,
                decided_at = CASE WHEN $2::text = 'rejected' THEN now() ELSE decided_at END,
                decision_note = CASE WHEN $2::text = 'rejected' THEN $4::text ELSE decision_note END WHERE id = $1`,
        [id, status, actor.userId, note || null]);
      await this.event(db, id, actor.userId, dto.decision === 'approved' ? 'reviewed' : 'rejected', note || undefined);
      if (status === 'reviewed') {
        await db.query(
          `INSERT INTO user_notifications (user_id, kind, title, body)
           SELECT u.id, 'credit', $1, $2 FROM users u WHERE u.is_active AND u.role = 'superadmin' AND u.filial_id IS NULL`,
          ['Avans / qarz so‘rovi tasdiqingizni kutmoqda', `${money(loan.amount)}, ${loan.months} oy. Bosh moliyachi ma’qulladi.`]);
      } else {
        await this.notify(db, loan.userId, 'Avans / qarz so‘rovingiz rad etildi', note);
      }
    });
    return this.one(id);
  }

  /** 2-bosqich: Yoshulli tasdiqlaydi (summa/muddatni kamaytirishi mumkin) yoki rad etadi. Bosh moliyachi bo'lsa, avval u ko'rishi shart. */
  async decide(id: number, actor: Actor, dto: { decision: 'approved' | 'rejected'; note?: string; amount?: number; months?: number }) {
    const note = (dto.note ?? '').trim();
    if (dto.decision === 'rejected' && note.length < 3) throw new BadRequestException('Rad etiş sababini yozing.');
    await this.dataSource.transaction(async (db) => {
      const [loan] = await db.query(`SELECT id, user_id AS "userId", amount::float8 AS amount, months, basis::float8 AS basis, status FROM credit_loans WHERE id = $1 FOR UPDATE`, [id]);
      if (!loan) throw new NotFoundException('So‘rov topilmadi.');
      if (loan.status !== 'pending' && loan.status !== 'reviewed') throw new ConflictException('So‘rov allaqachon ko‘rib chiqilgan.');
      if (dto.decision === 'approved' && loan.status === 'pending' && (await this.hasChief(db))) {
        throw new ConflictException('Avval Bosh moliyachi ko‘rib chiqişi kerak.');
      }
      let amount = loan.amount;
      let months = loan.months;
      if (dto.decision === 'approved') {
        const settings = await this.getSettings(db);
        amount = dto.amount ?? loan.amount;
        months = dto.months ?? loan.months;
        if (amount > loan.amount) throw new BadRequestException('Tasdiqlanadigan summa so‘ralgandan ko‘p bölmasligi kerak.');
        if (months > settings.maxMonths) throw new BadRequestException(`Muddat ${settings.maxMonths} oydan oshmasligi kerak.`);
        this.checkInstallment(amount, months, loan.basis, settings.maxMonths);
      }
      await db.query(
        `UPDATE credit_loans SET status = $2, amount = $3, months = $4, decided_by = $5, decided_at = now(), decision_note = $6 WHERE id = $1`,
        [id, dto.decision, amount, months, actor.userId, note || null]);
      await this.event(db, id, actor.userId, dto.decision, note || `${money(amount)}, ${months} oy`);
      await this.notify(db, loan.userId,
        dto.decision === 'approved' ? 'Avans / qarz so‘rovingiz tasdiqlandi' : 'Avans / qarz so‘rovingiz rad etildi',
        dto.decision === 'approved' ? `${money(amount)}, ${months} oy. Pulni moliyachi beradi.` : note);
    });
    return this.one(id);
  }

  /** Tasdiqlangan avansni berish (huquq va kassa tekshiruvi controller'da). Ushlash keyingi oydan boshlanadi. */
  async disburse(id: number, actor: Actor, method: 'cash' | 'card', beforeDisburse?: (amount: number) => Promise<void>) {
    const [loan] = await this.dataSource.query(`SELECT amount::float8 AS amount, status FROM credit_loans WHERE id = $1`, [id]);
    if (!loan) throw new NotFoundException('So‘rov topilmadi.');
    if (loan.status !== 'approved') throw new ConflictException('Faqat tasdiqlangan avansni berib böladi.');
    if (beforeDisburse) await beforeDisburse(loan.amount);
    await this.dataSource.transaction(async (db) => {
      const [row] = returnedRows(await db.query(
        `UPDATE credit_loans SET status = 'active', disbursed_by = $2, disbursed_at = now(), disbursed_method = $3, first_month = $4
          WHERE id = $1 AND status = 'approved' RETURNING user_id AS "userId", amount::float8 AS amount, months`,
        [id, actor.userId, method, addMonths(tashkentToday().slice(0, 7), 1)])) as { userId: number; amount: number; months: number }[];
      if (!row) throw new ConflictException('Avans allaqachon berilgan.');
      await this.event(db, id, actor.userId, 'disbursed', `${money(row.amount)} (${method === 'cash' ? 'naqd' : 'karta'})`);
      await this.notify(db, row.userId, 'Avans berildi', `${money(row.amount)} berildi. Qaytarish ${addMonths(tashkentToday().slice(0, 7), 1)} oylikdan boshlanadi (${row.months} oy).`);
    });
    return this.one(id);
  }

  /** Berilmagan (kutilayotgan yoki tasdiqlangan) so'rovni bekor qilish: superadmin yoki xodimning o'zi (faqat kutilayotganni). */
  async cancel(id: number, actor: Actor, reason: string) {
    const [loan] = await this.dataSource.query(`SELECT user_id AS "userId", status FROM credit_loans WHERE id = $1`, [id]);
    if (!loan) throw new NotFoundException('So‘rov topilmadi.');
    const own = loan.userId === actor.userId;
    if (actor.role !== 'superadmin' && !(own && (loan.status === 'pending' || loan.status === 'reviewed'))) throw new ForbiddenException('Bekor qiliş huquqingiz yöq.');
    if (!['pending', 'reviewed', 'approved'].includes(loan.status)) throw new ConflictException('Berilgan avansni bekor qilib bölmaydi.');
    await this.dataSource.transaction(async (db) => {
      await db.query(`UPDATE credit_loans SET status = 'cancelled', closed_at = now() WHERE id = $1`, [id]);
      await this.event(db, id, actor.userId, 'cancelled', reason.trim() || undefined);
      if (!own) await this.notify(db, loan.userId, 'Avans / qarz so‘rovingiz bekor qilindi', reason.trim() || 'Yoshulli bekor qildi.');
    });
    return this.one(id);
  }
}
