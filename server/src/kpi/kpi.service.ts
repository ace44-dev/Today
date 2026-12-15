import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { awardKpi } from './kpi-rules.js';
import { KPI_ROLES, PERIOD_PATTERN, type AwardKpiDto, type CreateKpiRuleDto, type SetKpiRatingDto, type SetSalaryDto, type UpdateKpiRuleDto, type UpdateKpiSettingsDto } from './kpi.dto.js';

const SETTING_SELECT = `good_amount AS "goodAmount", average_amount AS "averageAmount", bad_amount AS "badAmount", duties`;

/**
 * Avtomatik KPI (davomat olgan o'qituvchi/menejer ham shu yerda)
 * O'qituvchining avtomatik KPI'si (so'm; natija/tadbirda "ming so'm" bo'lgani uchun ×1000):
 * natijalar (yuklangan oyda +, noto'g'ri deb topilgan oyda −) va yakunlangan tadbirlardagi rollar (qatnashgan bo'lsa).
 * Mijoz (resultsStore/eventsStore) bilan bir xil qoida.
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
    SELECT user_id, period, 'ledger', amount FROM kpi_entries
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
         COALESCE(sum(amount) FILTER (WHERE source = 'ledger'), 0)::int AS "ledgerAmount"
  FROM entries
  WHERE ($1::int IS NULL OR user_id = $1) AND ($2::text IS NULL OR period = $2)
  GROUP BY user_id, period`;

@Injectable()
export class KpiService {
  constructor(private readonly dataSource: DataSource) {}

  private async currentPeriod(): Promise<string> {
    const [{ period }] = await this.dataSource.query(`SELECT to_char(now() AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM') AS period`);
    return period;
  }

  private checkPeriod(period: string) {
    if (!PERIOD_PATTERN.test(period)) throw new BadRequestException('Davr YYYY-OO ko‘rinishida bo‘lsin.');
  }

  /** Baholangan oyda — o'sha paytdagi oylik (saqlangan), baholanmagan oyda — joriy oylik. */
  async overview(periodParam?: string) {
    const period = periodParam || (await this.currentPeriod());
    this.checkPeriod(period);
    const settings = await this.dataSource.query(
      `SELECT role, ${SETTING_SELECT} FROM kpi_role_settings WHERE role = ANY($1) ORDER BY array_position($1::text[], role)`,
      [KPI_ROLES],
    );
    const employees = await this.dataSource.query(
      `SELECT u.id, u.full_name AS "fullName", u.role,
              COALESCE(r.base_salary, s.base_salary, 0) AS "baseSalary",
              r.rating, r.amount, COALESCE(r.note, '') AS note, r.updated_at AS "ratedAt"
       FROM users u
       LEFT JOIN kpi_salaries s ON s.user_id = u.id
       LEFT JOIN kpi_ratings r ON r.user_id = u.id AND r.period = $2
       WHERE u.is_active = true AND u.role = ANY($1)
       ORDER BY array_position($1::text[], u.role), u.full_name`,
      [KPI_ROLES, period],
    );
    const auto: { userId: number; resultsAmount: number; eventsAmount: number; attendanceAmount: number; ledgerAmount: number }[] = await this.dataSource.query(AUTO_KPI_SQL, [null, period]);
    const autoByUser = new Map(auto.map((row) => [row.userId, row]));
    return {
      period,
      settings,
      employees: employees.map((employee: { id: number }) => ({
        ...employee,
        resultsAmount: autoByUser.get(employee.id)?.resultsAmount ?? 0,
        eventsAmount: autoByUser.get(employee.id)?.eventsAmount ?? 0,
        attendanceAmount: autoByUser.get(employee.id)?.attendanceAmount ?? 0,
        ledgerAmount: autoByUser.get(employee.id)?.ledgerAmount ?? 0,
      })),
    };
  }

  /** Xodim o'z oyligi, KPI summasi va jami summani ko'radi (oxirgi 12 oy). */
  async mine(userId: number, role: string) {
    if (!(KPI_ROLES as readonly string[]).includes(role)) throw new NotFoundException('Sizga KPI berilmaydi.');
    const [setting] = await this.dataSource.query(`SELECT ${SETTING_SELECT} FROM kpi_role_settings WHERE role = $1`, [role]);
    const [salary] = await this.dataSource.query(`SELECT base_salary AS "baseSalary" FROM kpi_salaries WHERE user_id = $1`, [userId]);
    const rated: { period: string; rating: string; amount: number; baseSalary: number; note: string }[] = await this.dataSource.query(
      `SELECT period, rating, amount, base_salary AS "baseSalary", note FROM kpi_ratings WHERE user_id = $1`,
      [userId],
    );
    const auto: { period: string; resultsAmount: number; eventsAmount: number; attendanceAmount: number; ledgerAmount: number }[] = await this.dataSource.query(AUTO_KPI_SQL, [userId, null]);
    const currentSalary: number = salary?.baseSalary ?? 0;
    const periods = new Set([...rated.map((row) => row.period), ...auto.map((row) => row.period)]);
    const months = [...periods].sort().reverse().slice(0, 12).map((period) => {
      const rating = rated.find((row) => row.period === period);
      const extra = auto.find((row) => row.period === period);
      const baseSalary = rating?.baseSalary ?? currentSalary;
      const amount = rating?.amount ?? 0;
      const resultsAmount = extra?.resultsAmount ?? 0;
      const eventsAmount = extra?.eventsAmount ?? 0;
      const attendanceAmount = extra?.attendanceAmount ?? 0;
      const ledgerAmount = extra?.ledgerAmount ?? 0;
      return { period, rating: rating?.rating ?? null, note: rating?.note ?? '', baseSalary, amount, resultsAmount, eventsAmount, attendanceAmount, ledgerAmount, total: baseSalary + amount + resultsAmount + eventsAmount + attendanceAmount + ledgerAmount };
    });
    return { setting: setting ?? null, baseSalary: currentSalary, ratings: months };
  }

  async updateSettings(role: string, dto: UpdateKpiSettingsDto) {
    if (!(KPI_ROLES as readonly string[]).includes(role)) throw new NotFoundException('Bu rol uchun KPI belgilanmaydi.');
    if (!(dto.goodAmount >= dto.averageAmount && dto.averageAmount >= dto.badAmount)) {
      throw new BadRequestException('Summalar “yaxshi ≥ o‘rtacha ≥ yomon” tartibida bo‘lishi kerak.');
    }
    await this.dataSource.query(
      `INSERT INTO kpi_role_settings (role, good_amount, average_amount, bad_amount, duties)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (role) DO UPDATE SET good_amount = $2, average_amount = $3, bad_amount = $4, duties = $5, updated_at = now()`,
      [role, dto.goodAmount, dto.averageAmount, dto.badAmount, dto.duties.trim()],
    );
    return { ok: true };
  }

  private async assertKpiUser(userId: number) {
    const [user] = await this.dataSource.query(`SELECT role FROM users WHERE id = $1 AND is_active = true`, [userId]);
    if (!user || !(KPI_ROLES as readonly string[]).includes(user.role)) throw new NotFoundException('Xodim topilmadi yoki unga KPI berilmaydi.');
    return user as { role: string };
  }

  /** Xodimning asosiy oyligi; shu davrda baho allaqachon bo'lsa, o'sha oyning jami summasi ham yangilanadi. */
  async setSalary(dto: SetSalaryDto) {
    await this.assertKpiUser(dto.userId);
    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `INSERT INTO kpi_salaries (user_id, base_salary) VALUES ($1, $2)
         ON CONFLICT (user_id) DO UPDATE SET base_salary = $2, updated_at = now()`,
        [dto.userId, dto.baseSalary],
      );
      await manager.query(`UPDATE kpi_ratings SET base_salary = $3, updated_at = now() WHERE user_id = $1 AND period = $2`, [dto.userId, dto.period, dto.baseSalary]);
    });
    return { ok: true };
  }

  async setRating(dto: SetKpiRatingDto, actorId: number) {
    await this.assertKpiUser(dto.userId);
    const [salary] = await this.dataSource.query(`SELECT base_salary FROM kpi_salaries WHERE user_id = $1`, [dto.userId]);
    await this.dataSource.query(
      `INSERT INTO kpi_ratings (user_id, period, rating, amount, base_salary, note, rated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (user_id, period) DO UPDATE
         SET rating = $3, amount = $4, note = $6, rated_by = $7, updated_at = now()`,
      [dto.userId, dto.period, dto.rating, dto.amount, salary?.base_salary ?? 0, dto.note.trim(), actorId],
    );
    return { ok: true };
  }

  async clearRating(userId: number, period: string) {
    this.checkPeriod(period);
    await this.dataSource.query(`DELETE FROM kpi_ratings WHERE user_id = $1 AND period = $2`, [userId, period]);
    return { ok: true };
  }

  // ---- KPI qoidalari ----

  async rules() {
    return this.dataSource.query(
      `SELECT key, role, label, hint, amount, active, sort, kind, levels, updated_at AS "updatedAt" FROM kpi_rules ORDER BY sort, key`,
    );
  }

  /** Xodim o'z rolidagi qoidalarni ko'radi (qaysi ish uchun qancha KPI). */
  async rulesForRole(role: string) {
    return this.dataSource.query(
      `SELECT key, label, hint, amount, levels FROM kpi_rules
       WHERE role = $1 AND active AND (amount > 0 OR jsonb_array_length(levels) > 0) ORDER BY sort, key`,
      [role],
    );
  }

  /** Qo'lda beriladigan yangi qoida: rolga, ish nomi va summa bilan (kodda tayyor bo'lmagan ishlar uchun). */
  async createRule(dto: CreateKpiRuleDto) {
    const [row] = await this.dataSource.query(
      `INSERT INTO kpi_rules (key, role, label, hint, amount, kind, sort)
       VALUES ('custom_' || nextval('kpi_seq'), $1, $2, $3, $4, 'manual', 100 + currval('kpi_seq')::int)
       RETURNING key`,
      [dto.role, dto.label.trim(), (dto.hint ?? '').trim(), dto.amount],
    );
    return { ok: true, key: row.key as string };
  }

  async updateRule(key: string, dto: UpdateKpiRuleDto) {
    const [rule] = await this.dataSource.query(`SELECT kind FROM kpi_rules WHERE key = $1`, [key]);
    if (!rule) throw new NotFoundException('Bunday KPI qoidasi yo‘q.');
    if (dto.levels !== undefined) {
      if (!key.startsWith('result_')) throw new BadRequestException('Daraja jadvali faqat natija qoidalari uchun.');
      const labels = dto.levels.map((level) => level.label.trim().toLowerCase());
      if (new Set(labels).size !== labels.length) throw new BadRequestException('Darajalar nomi takrorlanmasin.');
    }
    await this.dataSource.query(
      `UPDATE kpi_rules SET amount = $2, active = $3,
         levels = COALESCE($4::jsonb, levels),
         label = CASE WHEN kind = 'manual' AND $5::text IS NOT NULL THEN $5 ELSE label END,
         updated_at = now()
       WHERE key = $1`,
      [key, dto.amount, dto.active, dto.levels ? JSON.stringify(dto.levels.map((level) => ({ label: level.label.trim(), amount: level.amount }))) : null, dto.label?.trim() ?? null],
    );
    return { ok: true };
  }

  /** Qo'lda KPI berish: faqat qoidadagi rolga tegishli faol xodimga. */
  async award(dto: AwardKpiDto) {
    const [rule] = await this.dataSource.query(`SELECT role, label, kind, active, amount FROM kpi_rules WHERE key = $1`, [dto.ruleKey]);
    if (!rule || rule.kind !== 'manual') throw new BadRequestException('Bu qoida qo‘lda berilmaydi.');
    if (!rule.active || rule.amount <= 0) throw new BadRequestException('Qoida o‘chirilgan yoki summasi 0.');
    const [user] = await this.dataSource.query(`SELECT role FROM users WHERE id = $1 AND is_active = true`, [dto.userId]);
    if (!user || user.role !== rule.role) throw new BadRequestException('Bu qoida shu xodim roliga tegishli emas.');
    const [{ id }] = await this.dataSource.query(`SELECT nextval('kpi_seq')::int AS id`);
    await awardKpi(this.dataSource, { userId: dto.userId, ruleKey: dto.ruleKey, refType: 'manual', refId: id, label: (dto.note ?? '').trim() });
    return { ok: true };
  }

  /** Xato berilgan qo'lda KPI'ni bekor qilish (avtomatik yozuvlar o'chirilmaydi). */
  async removeAward(entryId: number) {
    const rows = await this.dataSource.query(`DELETE FROM kpi_entries WHERE id = $1 AND ref_type = 'manual' RETURNING id`, [entryId]);
    if (!rows.length) throw new NotFoundException('Qo‘lda berilgan bunday KPI topilmadi.');
    return { ok: true };
  }

  /**
   * Tarix: KPI qayerdan kelgani (davomat, natija, tadbir, yangi yozuvlar). Eng yangisi tepada, oxirgi 200 ta.
   */
  async history(periodParam?: string, userId?: number) {
    const period = periodParam || (await this.currentPeriod());
    this.checkPeriod(period);
    return this.dataSource.query(
      `SELECT * FROM (
         SELECT e.user_id AS "userId", u.full_name AS "userName", e.created_at AS "at", COALESCE(r.label, e.rule_key) AS "source", e.label AS "detail", e.amount,
                  e.id AS "entryId", (e.ref_type = 'manual') AS "manual"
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
       ORDER BY h."at" DESC NULLS LAST LIMIT 200`,
      [period, userId ?? null],
    );
  }
}
