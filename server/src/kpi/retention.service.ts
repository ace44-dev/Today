import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { FilialScope } from '../filials/filial-scope.js';
import { userInScope } from '../filials/user-scope.js';
import {
  RETENTION_FIRST_PERIOD,
  RETENTION_PREPAID_MONTHS,
  classifyStudent,
  headManagerAward,
  isKpiCancelled,
  normalizeRetentionConfig,
  periodDue,
  previousPeriod,
  retentionAward,
  retentionPassed,
  retentionPercent,
  type RetentionConfig,
  type RetentionStatus,
} from './retention.js';

const CONFIG_KEYS: Record<keyof RetentionConfig, string> = { threshold: 'retentionThreshold', ratePct: 'retentionRatePct', settleDay: 'retentionSettleDay' };

const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;
const SETTLE_EVERY_MS = 30 * 60_000;
const MAX_AWARD = 1_000_000_000;

export interface RetentionStudent {
  studentId: string;
  fullName: string;
  groups: string;
  status: RetentionStatus;
  required: number;
  paid: number;
}

export interface RetentionResult {
  managerId: number;
  managerName: string;
  period: string;
  total: number;
  left: number;
  unpaid: number;
  retained: number;
  percent: number | null;
  passed: boolean;
  /** Oy tugagan va natija muhrlangan. */
  closed: boolean;
  /** Oy tugamagan: natija hozirgi holat bo'yicha, o'zgarishi mumkin. */
  provisional: boolean;
  cancelled: boolean;
  threshold: number;
  awardAmount: number | null;
}

/**
 * Menejerning saqlab qolish natijasi: oy boshida uning guruhlarida bo'lgan o'quvchilardan nechtasi qolgani va to'lovni
 * o'z vaqtida qilgani. Qoidalar `retention.ts` da. Guruh egasi — `groups.manager_user_id` (faqat o'ziga biriktirilganlar).
 */
@Injectable()
export class RetentionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RetentionService.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly dataSource: DataSource) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.settleClosedPeriods().catch((error) => this.logger.warn(`Saqlab qolish: ${error instanceof Error ? error.message : error}`)), SETTLE_EVERY_MS);
    this.timer.unref();
    void this.settleClosedPeriods().catch((error) => this.logger.warn(`Saqlab qolish: ${error instanceof Error ? error.message : error}`));
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  /** Yoshulli sozlagan chegara, bonus foizi va yopish sanasi. */
  async config(): Promise<RetentionConfig> {
    const rows: { key: string; value: string }[] = await this.dataSource.query(`SELECT key, value FROM settings WHERE key = ANY($1::text[])`, [Object.values(CONFIG_KEYS)]);
    const byKey = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    return normalizeRetentionConfig({ threshold: byKey[CONFIG_KEYS.threshold], ratePct: byKey[CONFIG_KEYS.ratePct], settleDay: byKey[CONFIG_KEYS.settleDay] });
  }

  async saveConfig(input: Partial<RetentionConfig>): Promise<RetentionConfig> {
    const next = normalizeRetentionConfig({ ...(await this.config()), ...input });
    for (const [field, value] of Object.entries(next) as [keyof RetentionConfig, number][]) {
      if (input[field] !== undefined && Number(input[field]) !== value) throw new BadRequestException('Qiymat noto‘g‘ri: chegara 1–100 %, bonus 0–10 %, sana 1–28.');
      await this.dataSource.query(
        `INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`, [CONFIG_KEYS[field], String(value)]);
    }
    return next;
  }

  async currentPeriod(): Promise<string> {
    const [{ period }] = await this.dataSource.query(`SELECT to_char(now() AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM') AS period`);
    return period;
  }

  private checkPeriod(period: string) {
    if (!PERIOD.test(period)) throw new BadRequestException('Davr YYYY-OO körinişida bölsin.');
  }

  /** Hisoblash: menejer guruhlaridagi o'quvchilar va ularning holati. */
  async compute(managerId: number, period: string): Promise<{ students: RetentionStudent[]; total: number; left: number; unpaid: number; retained: number }> {
    this.checkPeriod(period);
    const rows: {
      studentId: string;
      fullName: string;
      groups: string | null;
      leftInPeriod: boolean;
      stillEnrolled: boolean;
      required: string | number;
      paid: string | number;
    }[] = await this.dataSource.query(
      `WITH b AS (
         SELECT ($2 || '-01')::date AS start,
                (($2 || '-01')::date + interval '1 month')::date AS next_start,
                LEAST((($2 || '-01')::date + interval '1 month' - interval '1 day')::date, (now() AT TIME ZONE 'Asia/Tashkent')::date) AS asof
       ),
       mine AS (SELECT g.id, g.name FROM groups g WHERE g.manager_user_id = $1),
       joined AS (
         SELECT m.student_id FROM group_members m, b
          WHERE m.group_id IN (SELECT id FROM mine) AND (m.joined_at AT TIME ZONE 'Asia/Tashkent')::date < b.start
       ),
       departed AS (
         SELECT d.student_id,
                bool_or(NOT (d.reasons && ARRAY['moved_group', 'to_project']::varchar[] OR d.reason IN ('moved_group', 'to_project')) AND (d.created_at AT TIME ZONE 'Asia/Tashkent')::date < b.next_start) AS real_left,
                bool_or((d.reasons && ARRAY['moved_group', 'to_project']::varchar[] OR d.reason IN ('moved_group', 'to_project')) AND (d.created_at AT TIME ZONE 'Asia/Tashkent')::date < b.next_start) AS moved
           FROM group_departures d, b
          WHERE d.group_id IN (SELECT id FROM mine) AND (d.created_at AT TIME ZONE 'Asia/Tashkent')::date >= b.start
          GROUP BY d.student_id
       ),
       cohort AS (
         SELECT student_id FROM joined
         UNION
         SELECT student_id FROM departed
       ),
       elsewhere AS (
         -- Boshqa menejer guruhiga o'tgan o'quvchi markazdan ketmagan: bu menejer hisobiga kirmaydi.
         SELECT c.student_id FROM cohort c JOIN departed d ON d.student_id = c.student_id WHERE d.moved AND NOT d.real_left
       ),
       need AS (
         SELECT m.student_id,
                SUM(GREATEST(
                  CASE WHEN ((extract(year FROM b.start)::int * 12 + extract(month FROM b.start)::int)
                          - (extract(year FROM m.joined_at AT TIME ZONE 'Asia/Tashkent')::int * 12 + extract(month FROM m.joined_at AT TIME ZONE 'Asia/Tashkent')::int) + 1) <= 0 THEN 0
                       WHEN m.first_month_fee IS NOT NULL THEN m.first_month_fee + COALESCE(m.monthly_fee_override, g.monthly_fee) * (
                            (extract(year FROM b.start)::int * 12 + extract(month FROM b.start)::int)
                          - (extract(year FROM m.joined_at AT TIME ZONE 'Asia/Tashkent')::int * 12 + extract(month FROM m.joined_at AT TIME ZONE 'Asia/Tashkent')::int))
                       ELSE COALESCE(m.monthly_fee_override, g.monthly_fee) * (
                            (extract(year FROM b.start)::int * 12 + extract(month FROM b.start)::int)
                          - (extract(year FROM m.joined_at AT TIME ZONE 'Asia/Tashkent')::int * 12 + extract(month FROM m.joined_at AT TIME ZONE 'Asia/Tashkent')::int) + 1) END,
                  CASE WHEN m.first_month_fee IS NOT NULL THEN m.first_month_fee + COALESCE(m.monthly_fee_override, g.monthly_fee) * ${RETENTION_PREPAID_MONTHS - 1}
                       ELSE COALESCE(m.monthly_fee_override, g.monthly_fee) * ${RETENTION_PREPAID_MONTHS} END
                ))::float8 AS required
           FROM group_members m JOIN groups g ON g.id = m.group_id, b
          WHERE g.is_active AND COALESCE(m.monthly_fee_override, g.monthly_fee) > 0
            AND m.student_id IN (SELECT student_id FROM cohort)
            AND (m.joined_at AT TIME ZONE 'Asia/Tashkent')::date < b.next_start
          GROUP BY m.student_id
       ),
       paid AS (
         SELECT p.student_id, SUM(p.amount)::float8 AS paid
           FROM payments p LEFT JOIN groups pg ON pg.id = p.group_id, b
          WHERE p.student_id IN (SELECT student_id FROM cohort) AND p.paid_at <= b.asof AND (p.group_id IS NULL OR pg.is_active)
          GROUP BY p.student_id
       )
       SELECT s.id AS "studentId", s.full_name AS "fullName",
              (SELECT string_agg(mg.name, ', ' ORDER BY mg.name) FROM group_members mm JOIN mine mg ON mg.id = mm.group_id WHERE mm.student_id = s.id) AS groups,
              COALESCE((SELECT d.real_left FROM departed d WHERE d.student_id = c.student_id), false) AS "leftInPeriod",
              EXISTS (SELECT 1 FROM group_members mm WHERE mm.group_id IN (SELECT id FROM mine) AND mm.student_id = s.id) AS "stillEnrolled",
              COALESCE(n.required, 0) AS required, COALESCE(p.paid, 0) AS paid
         FROM cohort c
         JOIN student_intakes s ON s.id = c.student_id
         LEFT JOIN need n ON n.student_id = c.student_id
         LEFT JOIN paid p ON p.student_id = c.student_id
        WHERE c.student_id NOT IN (SELECT student_id FROM elsewhere)
        ORDER BY s.full_name`,
      [managerId, period],
    );
    const students: RetentionStudent[] = rows.map((row) => {
      const required = Number(row.required);
      const paid = Number(row.paid);
      return {
        studentId: row.studentId,
        fullName: row.fullName,
        groups: row.groups ?? '',
        required,
        paid,
        status: classifyStudent({ leftInPeriod: row.leftInPeriod, stillEnrolled: row.stillEnrolled, required, paid }),
      };
    });
    const count = (status: RetentionStatus) => students.filter((student) => student.status === status).length;
    return { students, total: students.length, left: count('left'), unpaid: count('unpaid'), retained: count('retained') };
  }

  /** Muhrlangan (yopilgan oy) yoki hozirgi holat bo'yicha natija. */
  async resultFor(managerId: number, managerName: string, period: string, today: string): Promise<RetentionResult & { students?: RetentionStudent[] }> {
    const closed = period < today;
    const [snapshot] = await this.dataSource.query(
      `SELECT total, left_count AS "left", unpaid_count AS unpaid, retained_count AS retained, passed FROM retention_results WHERE period = $1 AND manager_user_id = $2`,
      [period, managerId],
    );
    const cfg = await this.config();
    const counts = snapshot ?? (await this.compute(managerId, period));
    const percent = retentionPercent(counts);
    // Yopilgan oy: o'sha paytdagi chegara bilan muhrlangan natija (keyin sozlama o'zgarsa ham o'zgarmaydi).
    const passed = snapshot ? Boolean(snapshot.passed) : retentionPassed(percent, cfg.threshold);
    const [award] = await this.dataSource.query(`SELECT amount FROM kpi_entries WHERE rule_key = 'retention' AND ref_type = 'retention' AND ref_id = $1`, [`${managerId}:${period}`]);
    return {
      managerId,
      managerName,
      period,
      total: counts.total,
      left: counts.left,
      unpaid: counts.unpaid,
      retained: counts.retained,
      percent,
      passed,
      closed,
      provisional: !closed,
      cancelled: period >= RETENTION_FIRST_PERIOD && isKpiCancelled({ closed, total: counts.total, passed }),
      threshold: cfg.threshold,
      awardAmount: award?.amount ?? null,
    };
  }

  /** Menejer o'z natijasini (ro'yxat bilan), boshliq/superadmin esa tanlangan filiallardagi hamma menejerlarni ko'radi. */
  async view(user: { sub: number; role: string }, scope: FilialScope, periodParam: string | undefined, managerId: number | undefined) {
    const today = await this.currentPeriod();
    const period = periodParam || today;
    this.checkPeriod(period);
    if (period > today) throw new BadRequestException('Kelajak oyi uçun hisob yöq.');
    await this.settleClosedPeriods().catch((error) => this.logger.warn(`Saqlab qolish: ${error instanceof Error ? error.message : error}`));

    if (user.role === 'manager') {
      const [me] = await this.dataSource.query(`SELECT full_name AS "fullName" FROM users WHERE id = $1`, [user.sub]);
      const own = await this.resultFor(user.sub, me?.fullName ?? '', period, today);
      const { students } = await this.compute(user.sub, period);
      return { period, today, threshold: own.threshold, firstPeriod: RETENTION_FIRST_PERIOD, managers: [own], students, config: await this.config() };
    }

    const managers: { id: number; fullName: string }[] = await this.dataSource.query(
      `SELECT u.id, u.full_name AS "fullName" FROM users u
        WHERE u.role = 'manager' AND u.is_active AND ${userInScope('u', '$1', scope)} ORDER BY u.full_name`,
      [scope.ids],
    );
    const results = [];
    for (const manager of managers) results.push(await this.resultFor(manager.id, manager.fullName, period, today));
    let students: RetentionStudent[] | undefined;
    if (managerId && managers.some((manager) => manager.id === managerId)) students = (await this.compute(managerId, period)).students;
    const config = await this.config();
    return { period, today, threshold: config.threshold, firstPeriod: RETENTION_FIRST_PERIOD, managers: results, students: students ?? [], config };
  }

  /** Yopilgan oylarni muhrlaydi (har menejer uchun bir marta). Oldingi ikki oy tekshiriladi, funksiya boshlanishidan oldingilari emas. */
  async settleClosedPeriods(): Promise<void> {
    const today = await this.currentPeriod();
    const [{ day }] = await this.dataSource.query(`SELECT to_char(now() AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM-DD') AS day`);
    const cfg = await this.config();
    const rate = cfg.ratePct / 100;
    const periods = [previousPeriod(today), previousPeriod(previousPeriod(today))]
      .filter((period) => period >= RETENTION_FIRST_PERIOD && periodDue(period, day, cfg.settleDay)).reverse();
    if (!periods.length) return;
    const managers: { id: number; filialId: number | null }[] = await this.dataSource.query(
      `SELECT u.id, u.filial_id AS "filialId" FROM users u
        WHERE u.role = 'manager' AND u.is_active AND EXISTS (SELECT 1 FROM groups g WHERE g.manager_user_id = u.id)`,
    );
    for (const period of periods) {
      let settledNow = false;
      for (const manager of managers) {
        const [done] = await this.dataSource.query(`SELECT 1 FROM retention_results WHERE period = $1 AND manager_user_id = $2`, [period, manager.id]);
        if (done) continue;
        settledNow = true;
        const counts = await this.compute(manager.id, period);
        const percent = retentionPercent(counts);
        await this.dataSource.query(
          `INSERT INTO retention_results (period, manager_user_id, filial_id, total, left_count, unpaid_count, retained_count, percent, passed, closed)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true) ON CONFLICT (period, manager_user_id) DO NOTHING`,
          [period, manager.id, manager.filialId, counts.total, counts.left, counts.unpaid, counts.retained, percent, retentionPassed(percent, cfg.threshold)],
        );
        const amount = retentionAward(await this.paidInPeriod([manager.id], period), retentionPassed(percent, cfg.threshold), rate);
        if (amount > 0) await this.autoAward(manager.id, period, `${manager.id}:${period}`, amount, `${period}: saqlab qolish ${percent}% — to‘lovlarning ${cfg.ratePct}%`, manager.filialId);
      }
      // Faqat oy shu safar yopilganda: keyin bekor qilingan KPI qayta yozilib qolmasin.
      if (settledNow) await this.settleHeadManagers(period, cfg);
    }
  }

  /** Oy ichida menejer(lar) guruhlariga tushgan to'lovlar jami. */
  private async paidInPeriod(managerIds: number[], period: string): Promise<number> {
    if (!managerIds.length) return 0;
    const [row] = await this.dataSource.query(
      `SELECT COALESCE(SUM(p.amount), 0)::float8 AS total FROM payments p JOIN groups g ON g.id = p.group_id
        WHERE g.manager_user_id = ANY($1::int[]) AND p.paid_at >= ($2 || '-01')::date AND p.paid_at < (($2 || '-01')::date + interval '1 month')`,
      [managerIds, period],
    );
    return Number(row?.total ?? 0);
  }

  /** Avtomatik KPI: superadmin keyin o'zgartirgan summa qayta yozilmaydi. */
  private async autoAward(userId: number, period: string, refId: string, amount: number, label: string, filialId: number | null) {
    await this.dataSource.query(
      `INSERT INTO kpi_entries (user_id, rule_key, amount, period, ref_type, ref_id, label, filial_id)
       VALUES ($1, 'retention', $2, $3, 'retention', $4, $5, $6) ON CONFLICT (rule_key, ref_type, ref_id) DO NOTHING`,
      [userId, amount, period, refId, label, filialId],
    );
  }

  /** Bosh menejer (markaziy rol, filiali yo'q): hamma menejerlarning yopilgan oy natijalari o'rtachasi bo'yicha. */
  private async settleHeadManagers(period: string, cfg: RetentionConfig) {
    const heads: { id: number }[] = await this.dataSource.query(`SELECT id FROM users WHERE role = 'head_manager' AND is_active`);
    if (!heads.length) return;
    const results: { managerId: number; percent: string | null }[] = await this.dataSource.query(
      `SELECT manager_user_id AS "managerId", percent FROM retention_results WHERE period = $1 AND closed`, [period]);
    if (!results.length) return;
    const rows = [];
    for (const result of results) rows.push({ percent: result.percent === null ? null : Number(result.percent), paidTotal: await this.paidInPeriod([result.managerId], period) });
    const amount = headManagerAward(rows, { threshold: cfg.threshold, rate: cfg.ratePct / 100 });
    if (amount <= 0) return;
    for (const head of heads) await this.autoAward(head.id, period, `head:${head.id}:${period}`, amount, `${period}: menejerlar saqlab qolishi — to‘lovlarning ${cfg.ratePct}%`, null);
  }

  /**
   * Superadmin shart bajarilgan oy uchun menejerga KPI belgilaydi (summa o'zgartirilishi mumkin; 0 — olib tashlash).
   * Oy yopilganda shart bajarilmagan bo'lsa, menejerning shu oydagi butun KPI'si bekor bo'ladi (bu summa ham).
   */
  async award(managerId: number, period: string, amount: number, scope: FilialScope) {
    this.checkPeriod(period);
    if (!Number.isInteger(amount) || amount < 0 || amount > MAX_AWARD) throw new BadRequestException('KPI summasi 0 dan 1 000 000 000 gaçä butun son bölsin.');
    const today = await this.currentPeriod();
    if (period > today) throw new BadRequestException('Kelajak oyi uçun KPI belgilab bölmaydi.');
    if (period < RETENTION_FIRST_PERIOD) throw new BadRequestException(`Saqlab qolish hisobi ${RETENTION_FIRST_PERIOD} oyidan boşlanadi.`);
    const [manager] = await this.dataSource.query(
      `SELECT u.id, u.full_name AS "fullName", u.filial_id AS "filialId" FROM users u
        WHERE u.id = $1 AND u.role = 'manager' AND u.is_active AND ${userInScope('u', '$2', scope)}`,
      [managerId, scope.ids],
    );
    if (!manager) throw new NotFoundException('Menejer topilmadi.');
    const result = await this.resultFor(managerId, manager.fullName, period, today);
    const refId = `${managerId}:${period}`;
    if (amount === 0) {
      await this.dataSource.query(`DELETE FROM kpi_entries WHERE rule_key = 'retention' AND ref_type = 'retention' AND ref_id = $1`, [refId]);
      return { ok: true, awardAmount: null };
    }
    if (!result.passed) throw new ForbiddenException(`KPI belgilaş uçun saqlab qolish ${result.threshold}% dan kam bölmasligi kerak (hozir ${result.percent ?? 0}%).`);
    await this.dataSource.query(
      `INSERT INTO kpi_entries (user_id, rule_key, amount, period, ref_type, ref_id, label, filial_id)
       VALUES ($1, 'retention', $2, $3, 'retention', $4, $5, $6)
       ON CONFLICT (rule_key, ref_type, ref_id) DO UPDATE SET amount = EXCLUDED.amount, label = EXCLUDED.label`,
      [managerId, amount, period, refId, `${period}: saqlab qolish ${result.percent}% (${result.retained}/${result.total})`, manager.filialId],
    );
    return { ok: true, awardAmount: amount };
  }

  /** Yopilgan va shart bajarilmagan oylar (KPI hisobi bekor qilinadi). */
  async cancelledPeriods(managerIds: number[], period?: string): Promise<Map<number, Map<string, { percent: number | null }>>> {
    const out = new Map<number, Map<string, { percent: number | null }>>();
    if (!managerIds.length) return out;
    const rows: { managerId: number; period: string; percent: string | null }[] = await this.dataSource.query(
      `SELECT manager_user_id AS "managerId", period, percent::text FROM retention_results
        WHERE manager_user_id = ANY($1::int[]) AND closed AND total > 0 AND NOT passed AND period >= $3 AND ($2::text IS NULL OR period = $2)`,
      [managerIds, period ?? null, RETENTION_FIRST_PERIOD],
    );
    for (const row of rows) {
      const map = out.get(row.managerId) ?? new Map();
      map.set(row.period, { percent: row.percent === null ? null : Number(row.percent) });
      out.set(row.managerId, map);
    }
    return out;
  }
}
