import { registerPlanSettler, type PlanSettleOptions } from './kpi-hooks.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { userInScope } from '../filials/user-scope.js';
import { BadRequestException, Injectable, Logger, NotFoundException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { FinanceService } from '../finance/finance.service.js';
import { averagePercent, fixedPlanAmount, openPlanPeriods, planKpiAmount } from './kpi-plan.js';
import { recordKpi } from './kpi-rules.js';
import { KPI_ROLES, PERIOD_PATTERN, type PenalizeKpiDto, type UpdateKpiRuleDto } from './kpi.dto.js';
import { RetentionService } from './retention.service.js';

/**
 * Xodimning KPI'si oy bo'yicha manbalarga ajratiladi:
 * natijalar (yuklangan oyda +, noto'g'ri deb topilgan oyda −), davomat, yakunlangan tadbirlardagi rollar,
 * kpi_entries daftari: tayyor ishlar (anketa, varaq), bajarilgan vazifalar ('task') va olib qo'yilgan KPI ('penalty').
 * Natija/tadbir "ming so'm"da saqlangani uchun ×1000.
 */
const AUTO_KPI_SQL = `
  WITH entries AS (
    SELECT teacher_id AS user_id, to_char(created_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM') AS period, 'results' AS source, kpi * 1000 AS amount
      FROM teacher_results
    UNION ALL
    SELECT teacher_id, to_char(flag_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM'), 'results', -kpi * 1000
      FROM teacher_results WHERE flag_at IS NOT NULL
    UNION ALL
    SELECT attendance_by, to_char(attendance_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM'), 'attendance', attendance_kpi
      FROM lesson_plans WHERE attendance_by IS NOT NULL AND attendance_at IS NOT NULL AND attendance_kpi > 0
    UNION ALL
    SELECT user_id, period, CASE rule_key WHEN 'task' THEN 'tasks' WHEN 'penalty' THEN 'penalty' ELSE 'ledger' END, amount FROM kpi_entries
    UNION ALL
    SELECT a.teacher_id, to_char(GREATEST(e.completed_at, COALESCE(a.restored_at, e.completed_at)) AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM'), 'events', r.kpi * 1000
      FROM event_assignments a
      JOIN events e ON e.id = a.event_id
      JOIN event_roles r ON r.id = a.role_id
      WHERE e.status = 'completed' AND e.completed_at IS NOT NULL AND a.attended
  )
  SELECT user_id AS "userId", period,
         COALESCE(sum(amount) FILTER (WHERE source = 'results'), 0)::int AS "resultsAmount",
         COALESCE(sum(amount) FILTER (WHERE source = 'events'), 0)::int AS "eventsAmount",
         COALESCE(sum(amount) FILTER (WHERE source = 'attendance'), 0)::int AS "attendanceAmount",
         COALESCE(sum(amount) FILTER (WHERE source = 'ledger'), 0)::int AS "ledgerAmount",
         COALESCE(sum(amount) FILTER (WHERE source = 'tasks'), 0)::int AS "tasksAmount",
         COALESCE(sum(amount) FILTER (WHERE source = 'penalty'), 0)::int AS "penaltyAmount"
  FROM entries
  WHERE ($1::int IS NULL OR user_id = $1) AND ($2::text IS NULL OR period = $2)
  GROUP BY user_id, period`;

type Auto = {
  userId: number;
  period: string;
  resultsAmount: number;
  eventsAmount: number;
  attendanceAmount: number;
  ledgerAmount: number;
  tasksAmount: number;
  penaltyAmount: number;
};

const autoTotal = (row?: Partial<Auto>) =>
  (row?.resultsAmount ?? 0) + (row?.eventsAmount ?? 0) + (row?.attendanceAmount ?? 0) + (row?.ledgerAmount ?? 0) + (row?.tasksAmount ?? 0) + (row?.penaltyAmount ?? 0);

const SETTLE_EVERY_MS = 30 * 60_000;

@Injectable()
export class KpiService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KpiService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly dataSource: DataSource,
    private readonly finance: FinanceService,
    private readonly retention: RetentionService,
  ) {}

  onModuleInit() {
    registerPlanSettler((options) => this.settleAccountantPlans(options));
    this.timer = setInterval(() => void this.settleAccountantPlans().catch((error) => this.logger.warn(`Moliyachi plan KPI: ${error instanceof Error ? error.message : error}`)), SETTLE_EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    registerPlanSettler(null);
    if (this.timer) clearInterval(this.timer);
  }

  /**
   * Moliyachi oylik plan KPI'si: o'z guruhlari rejasining yig'ilgan foiziga qarab belgilangan summaning shuncha foizi.
   * Joriy oy va (muddat ichida) o'tgan oy qayta hisoblanadi; muddat o'tgach yozuv o'zgarmaydi.
   * Faqat o'ziga biriktirilgan guruhlar sanaladi; filialda yagona moliyachi bo'lsa biriktirilmagan guruhlar ham uniki.
   */
  async settleAccountantPlans(options: PlanSettleOptions = {}): Promise<void> {
    await this.settleAccountantOnly(options);
    // Bosh moliyachi foizi hamma moliyachiga bog'liq: har to'lovda emas, umumiy (davriy) hisobda yangilanadi.
    if (options.userId === undefined && options.filialId === undefined) await this.settleChiefPlans();
  }

  /**
   * Bosh moliyachi plan KPI'si (markaziy rol, filiali yo'q): hamma faol moliyachilar plan foizining o'rtachasi
   * (masalan 90 % va 75 % → 82,5 %), so'ng moliyachidagi kabi chegaradan 0 dan to'liq summagacha.
   */
  private async settleChiefPlans(): Promise<void> {
    const [rule] = await this.dataSource.query(
      `SELECT amount, currency, usd_rate AS "usdRate", grace_days AS "graceDays", min_percent AS "minPercent" FROM kpi_rules WHERE key = 'chief_accountant_plan' AND active`,
    );
    if (!rule) return;
    const fixed = fixedPlanAmount(rule);
    if (fixed <= 0) return;
    const chiefs: { id: number }[] = await this.dataSource.query(`SELECT id FROM users WHERE role = 'chief_accountant' AND is_active`);
    if (!chiefs.length) return;
    const [{ today }] = await this.dataSource.query(`SELECT (now() AT TIME ZONE 'Asia/Tashkent')::date::text AS today`);
    const periods = openPlanPeriods(today, rule.graceDays);
    const accountants: { id: number; filialId: number; sole: boolean }[] = await this.dataSource.query(
      `SELECT u.id, u.filial_id AS "filialId",
              (SELECT count(*) FROM users x WHERE x.role = 'accountant' AND x.is_active AND x.filial_id = u.filial_id) = 1 AS sole
         FROM users u WHERE u.role = 'accountant' AND u.is_active AND u.filial_id IS NOT NULL`,
    );
    for (const period of periods) {
      const percents: number[] = [];
      for (const accountant of accountants) {
        const scope = { ids: [accountant.filialId], allowed: [accountant.filialId], all: true, writeId: accountant.filialId };
        const status = await this.finance.planTotals(period, scope, { role: 'accountant', userId: accountant.id, strict: !accountant.sole }, period === periods[periods.length - 1] ? 0 : rule.graceDays);
        // Rejasi yo'q moliyachi (guruhi biriktirilmagan) o'rtachani tushirmaydi.
        if (status.expected > 0) percents.push((status.paid / status.expected) * 100);
      }
      const percent = averagePercent(percents);
      const amount = planKpiAmount(fixed, percent, rule.minPercent);
      const label = `${period} oy plani: moliyachilar o‘rtacha ${Math.round(percent * 10) / 10}% yig‘di`;
      for (const chief of chiefs) {
        const refId = `${chief.id}:${period}`;
        if (amount > 0) {
          await this.dataSource.query(
            `INSERT INTO kpi_entries (user_id, rule_key, amount, period, ref_type, ref_id, label, filial_id)
             VALUES ($1, 'chief_accountant_plan', $2, $3, 'plan', $4, $5, NULL)
             ON CONFLICT (rule_key, ref_type, ref_id) DO UPDATE SET amount = EXCLUDED.amount, label = EXCLUDED.label`,
            [chief.id, amount, period, refId, label],
          );
        } else {
          await this.dataSource.query(`DELETE FROM kpi_entries WHERE rule_key = 'chief_accountant_plan' AND ref_type = 'plan' AND ref_id = $1`, [refId]);
        }
      }
    }
  }

  private async settleAccountantOnly(options: PlanSettleOptions = {}): Promise<void> {
    const [rule] = await this.dataSource.query(
      `SELECT amount, currency, usd_rate AS "usdRate", grace_days AS "graceDays", min_percent AS "minPercent" FROM kpi_rules WHERE key = 'accountant_plan' AND active`,
    );
    if (!rule) return;
    const fixed = fixedPlanAmount(rule);
    if (fixed <= 0) return;
    const [{ today }] = await this.dataSource.query(`SELECT (now() AT TIME ZONE 'Asia/Tashkent')::date::text AS today`);
    const periods = openPlanPeriods(today, rule.graceDays);
    const accountants: { id: number; filialId: number; sole: boolean }[] = await this.dataSource.query(
      `SELECT u.id, u.filial_id AS "filialId",
              (SELECT count(*) FROM users x WHERE x.role = 'accountant' AND x.is_active AND x.filial_id = u.filial_id) = 1 AS sole
         FROM users u WHERE u.role = 'accountant' AND u.is_active AND u.filial_id IS NOT NULL
          AND ($1::int IS NULL OR u.id = $1) AND ($2::int IS NULL OR u.filial_id = $2)`,
      [options.userId ?? null, options.filialId ?? null],
    );
    for (const accountant of accountants) {
      const scope = { ids: [accountant.filialId], allowed: [accountant.filialId], all: true, writeId: accountant.filialId };
      for (const period of periods) {
        const status = await this.finance.planTotals(period, scope, { role: 'accountant', userId: accountant.id, strict: !accountant.sole }, period === periods[periods.length - 1] ? 0 : rule.graceDays);
        const percent = status.expected > 0 ? (status.paid / status.expected) * 100 : 0;
        const amount = planKpiAmount(fixed, percent, rule.minPercent);
        const label = `${period} oy plani: ${Math.round(percent * 10) / 10}% yig‘ildi`;
        const refId = `${accountant.id}:${period}`;
        if (amount > 0) {
          await this.dataSource.query(
            `INSERT INTO kpi_entries (user_id, rule_key, amount, period, ref_type, ref_id, label, filial_id)
             VALUES ($1, 'accountant_plan', $2, $3, 'plan', $4, $5, $6)
             ON CONFLICT (rule_key, ref_type, ref_id) DO UPDATE SET amount = EXCLUDED.amount, label = EXCLUDED.label`,
            [accountant.id, amount, period, refId, label, accountant.filialId],
          );
        } else {
          // Plan foizi 0 ga tushsa (masalan guruhlari boshqaga o'tsa) oldingi yozuv olib tashlanadi.
          await this.dataSource.query(`DELETE FROM kpi_entries WHERE rule_key = 'accountant_plan' AND ref_type = 'plan' AND ref_id = $1`, [refId]);
        }
      }
    }
  }

  private async currentPeriod(): Promise<string> {
    const [{ period }] = await this.dataSource.query(`SELECT to_char(now() AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM') AS period`);
    return period;
  }

  private checkPeriod(period: string) {
    if (!PERIOD_PATTERN.test(period)) throw new BadRequestException('Davr YYYY-OO körinişida bölsin.');
  }

  /** Xodimlar bo'yicha: oylik (Oyliklar bo'limida belgilanadi) va tanlangan oydagi KPI manbalari. */
  async overview(periodParam: string | undefined, scope: FilialScope, only?: string) {
    const period = periodParam || (await this.currentPeriod());
    this.checkPeriod(period);
    await this.settleAccountantPlans().catch((error) => this.logger.warn(`Moliyachi plan KPI: ${error instanceof Error ? error.message : error}`));
    const employees = await this.dataSource.query(
      `SELECT u.id, u.full_name AS "fullName", u.role, COALESCE(u.monthly_salary, 0)::float8 AS "monthlySalary"
       FROM users u
       WHERE u.is_active = true AND u.role = ANY($1) AND ${userInScope('u', '$2', scope)}
       ORDER BY array_position($1::text[], u.role), u.full_name`,
      [only ? [only] : KPI_ROLES, scope.ids],
    );
    const auto: Auto[] = await this.dataSource.query(AUTO_KPI_SQL, [null, period]);
    const autoByUser = new Map(auto.map((row) => [row.userId, row]));
    // Menejer: saqlab qolish chegaradan kam bo'lgan yopiq oyda KPI bekor (summa saqlanadi, lekin hisobga olinmaydi).
    const cancelled = await this.retention.cancelledPeriods(employees.filter((employee: { role: string }) => employee.role === 'manager').map((employee: { id: number }) => employee.id), period);
    return {
      period,
      employees: employees.map((employee: { id: number }) => {
        const row = autoByUser.get(employee.id);
        const cancel = cancelled.get(employee.id)?.get(period);
        return {
          ...employee,
          cancelled: Boolean(cancel),
          cancelReason: cancel ? `Saqlab qolish ${cancel.percent ?? 0}% (chegaradan kam): shu oy KPI'si bekor qilindi` : null,
          cancelledAmount: cancel ? autoTotal(row) : 0,
          resultsAmount: row?.resultsAmount ?? 0,
          eventsAmount: row?.eventsAmount ?? 0,
          attendanceAmount: row?.attendanceAmount ?? 0,
          ledgerAmount: row?.ledgerAmount ?? 0,
          tasksAmount: row?.tasksAmount ?? 0,
          penaltyAmount: row?.penaltyAmount ?? 0,
          kpiAmount: cancel ? 0 : autoTotal(row),
        };
      }),
    };
  }

  /** Xodim o'z oyligi va oylar bo'yicha KPI'sini ko'radi (oxirgi 12 oy). */
  async mine(userId: number, role: string) {
    if (!(KPI_ROLES as readonly string[]).includes(role)) throw new NotFoundException('Sizga KPI berilmaydi.');
    if (role === 'accountant') await this.settleAccountantPlans().catch((error) => this.logger.warn(`Moliyachi plan KPI: ${error instanceof Error ? error.message : error}`));
    const [user] = await this.dataSource.query(`SELECT COALESCE(monthly_salary, 0)::float8 AS salary FROM users WHERE id = $1`, [userId]);
    const monthlySalary: number = user?.salary ?? 0;
    const auto: Auto[] = await this.dataSource.query(AUTO_KPI_SQL, [userId, null]);
    const cancelled = role === 'manager' ? (await this.retention.cancelledPeriods([userId])).get(userId) : undefined;
    const months = auto
      .map((row) => {
        const cancel = cancelled?.get(row.period);
        const kpiAmount = cancel ? 0 : autoTotal(row);
        return { ...row, kpiAmount, total: monthlySalary + kpiAmount, cancelled: Boolean(cancel), cancelReason: cancel ? `Saqlab qolish ${cancel.percent ?? 0}% (chegaradan kam): KPI bekor qilindi` : null };
      })
      .sort((a, b) => b.period.localeCompare(a.period))
      .slice(0, 12)
      .map(({ userId: _userId, ...rest }) => rest);
    return { monthlySalary, months };
  }

  // ---- "Nimaga KPI beriladi": tayyor ishlar uchun summa ----

  /** `only` — bosh moliyachi uchun: faqat shu roldagi qoidalar. */
  async rules(only?: string) {
    return this.dataSource.query(
      `SELECT key, role, label, hint, amount, active, sort, levels, kind, currency, usd_rate AS "usdRate", grace_days AS "graceDays", min_percent AS "minPercent", discount_scaled AS "discountScaled", updated_at AS "updatedAt" FROM kpi_rules WHERE ($1::text IS NULL OR role = $1) ORDER BY sort, key`,
      [only ?? null],
    );
  }

  /** Xodim o'z rolidagi qoidalarni ko'radi (qaysi ish uchun qancha KPI). */
  async rulesForRole(role: string) {
    return this.dataSource.query(
      `SELECT key, label, hint, amount, levels, kind, currency, usd_rate AS "usdRate", grace_days AS "graceDays", min_percent AS "minPercent", discount_scaled AS "discountScaled" FROM kpi_rules
       WHERE role = $1 AND active AND (amount > 0 OR jsonb_array_length(levels) > 0) ORDER BY sort, key`,
      [role],
    );
  }

  async updateRule(key: string, dto: UpdateKpiRuleDto, only?: string) {
    const [rule] = await this.dataSource.query(`SELECT key, role, kind, currency, usd_rate AS "usdRate" FROM kpi_rules WHERE key = $1`, [key]);
    if (!rule || (only && rule.role !== only)) throw new NotFoundException('Bunday KPI qoidasi yöq.');
    const isPlan = rule.kind === 'plan';
    // Umumiy xodim davomati KPI'sining chegarasi (%) ham shu maydonda.
    const allowsMin = isPlan || key === 'hr_staff_attendance';
    if (!isPlan && (dto.currency !== undefined || dto.usdRate !== undefined || dto.graceDays !== undefined || (dto.minPercent !== undefined && !allowsMin))) {
      throw new BadRequestException('Valyuta, kurs, muddat va minimal foiz faqat plan qoidasi uçun.');
    }
    if (dto.discountScaled !== undefined && key !== 'deal_agreed') {
      throw new BadRequestException('Chegirmaga qarab kamaytirish faqat \u00abkelişildi\u00bb qoidasi uçun.');
    }
    const currency = dto.currency ?? rule.currency;
    const usdRate = dto.usdRate ?? rule.usdRate;
    if (isPlan && dto.active && dto.amount > 0 && currency === 'USD' && usdRate <= 0) {
      throw new BadRequestException('Dollar kursini (söm) kiriting.');
    }
    if (dto.levels !== undefined) {
      if (!key.startsWith('result_') && key !== 'staff_attendance') throw new BadRequestException('Daraja jadvali faqat natija va davomat qoidalari uçun.');
      if (key === 'staff_attendance' && dto.levels.some((l) => { const n = Number(l.label.trim().replace('%', '')); return !Number.isFinite(n) || n <= 0 || n > 100; })) {
        throw new BadRequestException('Davomat pog‘onasi foiz bölişi kerak: masalan 90, 95 yoki 100.');
      }
      const labels = dto.levels.map((level) => level.label.trim().toLowerCase());
      if (new Set(labels).size !== labels.length) throw new BadRequestException('Darajalar nomi takrorlanmasin.');
    }
    await this.dataSource.query(
      `UPDATE kpi_rules SET amount = $2, active = $3, levels = COALESCE($4::jsonb, levels),
              currency = COALESCE($5, currency), usd_rate = COALESCE($6, usd_rate), grace_days = COALESCE($7, grace_days), discount_scaled = COALESCE($8, discount_scaled), min_percent = COALESCE($9, min_percent), updated_at = now() WHERE key = $1`,
      [key, dto.amount, dto.active, dto.levels ? JSON.stringify(dto.levels.map((level) => ({ label: level.label.trim(), amount: level.amount }))) : null, dto.currency ?? null, dto.usdRate ?? null, dto.graceDays ?? null, dto.discountScaled ?? null, dto.minPercent ?? null],
    );
    return { ok: true };
  }

  // ---- KPI olib qo'yish (jarima) ----

  async penalize(dto: PenalizeKpiDto, scope: FilialScope, only?: string) {
    const [user] = await this.dataSource.query(`SELECT role FROM users u WHERE id = $1 AND is_active = true AND ${userInScope('u', '$2', scope)}`, [dto.userId, scope.ids]);
    if (!user || !(KPI_ROLES as readonly string[]).includes(user.role) || (only && user.role !== only)) throw new NotFoundException('Xodim topilmadi yoki unga KPI berilmaydi.');
    const [{ id }] = await this.dataSource.query(`SELECT nextval('kpi_seq')::int AS id`);
    await recordKpi(this.dataSource, { userId: dto.userId, ruleKey: 'penalty', amount: -dto.amount, refType: 'penalty', refId: id, label: dto.reason.trim() });
    return { ok: true };
  }

  /** Xato olib qo'yilgan KPI'ni qaytarish (faqat jarima yozuvi o'chadi, boshqa yozuvlar emas). */
  async removePenalty(entryId: number, scope: FilialScope, only?: string) {
    const rows = await this.dataSource.query(
      `DELETE FROM kpi_entries k WHERE k.id = $1 AND k.ref_type = 'penalty'
         AND EXISTS (SELECT 1 FROM users u WHERE u.id = k.user_id AND ($3::text IS NULL OR u.role = $3) AND ${userInScope('u', '$2', scope)}) RETURNING k.id`,
      [entryId, scope.ids, only ?? null],
    );
    if (!rows.length) throw new NotFoundException('Bunday olib qöyilgan KPI topilmadi.');
    return { ok: true };
  }

  /**
   * Tarix: KPI qayerdan kelgani (davomat, natija, tadbir, vazifa, yangi yozuvlar). Eng yangisi tepada, oxirgi 200 ta.
   */
  async history(periodParam: string | undefined, userId: number | undefined, scope: FilialScope, only?: string) {
    const period = periodParam || (await this.currentPeriod());
    this.checkPeriod(period);
    return this.dataSource.query(
      `SELECT * FROM (
         SELECT e.user_id AS "userId", u.full_name AS "userName", e.created_at AS "at",
                  COALESCE(r.label, CASE e.rule_key WHEN 'task' THEN 'Vazifa bajarildi' WHEN 'penalty' THEN 'KPI olib qo‘yildi' WHEN 'retention' THEN 'Saqlab qolish KPI' ELSE e.rule_key END) AS "source",
                  e.label AS "detail", e.amount, e.id AS "entryId", (e.ref_type = 'penalty') AS "penalty"
           FROM kpi_entries e JOIN users u ON u.id = e.user_id LEFT JOIN kpi_rules r ON r.key = e.rule_key
           WHERE e.period = $1
         UNION ALL
         SELECT t.teacher_id, u.full_name, t.created_at, 'Natija', t.student_name, t.kpi * 1000, NULL::int, false
           FROM teacher_results t JOIN users u ON u.id = t.teacher_id
           WHERE to_char(t.created_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM') = $1 AND t.kpi > 0
         UNION ALL
         SELECT t.teacher_id, u.full_name, t.flag_at, 'Natija bekor qilindi', t.student_name, -t.kpi * 1000, NULL::int, false
           FROM teacher_results t JOIN users u ON u.id = t.teacher_id
           WHERE t.flag_at IS NOT NULL AND to_char(t.flag_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM') = $1 AND t.kpi > 0
         UNION ALL
         SELECT l.attendance_by, u.full_name, l.attendance_at, 'Davomat', l.topic, l.attendance_kpi, NULL::int, false
           FROM lesson_plans l JOIN users u ON u.id = l.attendance_by
           WHERE l.attendance_at IS NOT NULL AND l.attendance_kpi > 0 AND to_char(l.attendance_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM') = $1
         UNION ALL
         SELECT a.teacher_id, u.full_name, e.completed_at, 'Tadbir', e.title || ' · ' || r.name, r.kpi * 1000, NULL::int, false
           FROM event_assignments a JOIN events e ON e.id = a.event_id JOIN event_roles r ON r.id = a.role_id JOIN users u ON u.id = a.teacher_id
           WHERE e.status = 'completed' AND a.attended AND e.completed_at IS NOT NULL AND to_char(e.completed_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM') = $1
       ) h
       WHERE ($2::int IS NULL OR h."userId" = $2)
         AND h."userId" IN (SELECT u.id FROM users u WHERE ($4::text IS NULL OR u.role = $4) AND ${userInScope('u', '$3', scope)})
       ORDER BY h."at" DESC NULLS LAST LIMIT 200`,
      [period, userId ?? null, scope.ids, only ?? null],
    );
  }
}
