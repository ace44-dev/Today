import type { FilialScope } from '../filials/filial-scope.js';
import { userInScope } from '../filials/user-scope.js';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { recordKpi } from './kpi-rules.js';
import { KPI_ROLES, PERIOD_PATTERN, type PenalizeKpiDto, type UpdateKpiRuleDto } from './kpi.dto.js';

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

@Injectable()
export class KpiService {
  constructor(private readonly dataSource: DataSource) {}

  private async currentPeriod(): Promise<string> {
    const [{ period }] = await this.dataSource.query(`SELECT to_char(now() AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM') AS period`);
    return period;
  }

  private checkPeriod(period: string) {
    if (!PERIOD_PATTERN.test(period)) throw new BadRequestException('Davr YYYY-OO körinişida bölsin.');
  }

  /** Xodimlar bo'yicha: oylik (Oyliklar bo'limida belgilanadi) va tanlangan oydagi KPI manbalari. */
  async overview(periodParam: string | undefined, scope: FilialScope) {
    const period = periodParam || (await this.currentPeriod());
    this.checkPeriod(period);
    const employees = await this.dataSource.query(
      `SELECT u.id, u.full_name AS "fullName", u.role, COALESCE(u.monthly_salary, 0)::float8 AS "monthlySalary"
       FROM users u
       WHERE u.is_active = true AND u.role = ANY($1) AND ${userInScope('u', '$2', scope)}
       ORDER BY array_position($1::text[], u.role), u.full_name`,
      [KPI_ROLES, scope.ids],
    );
    const auto: Auto[] = await this.dataSource.query(AUTO_KPI_SQL, [null, period]);
    const autoByUser = new Map(auto.map((row) => [row.userId, row]));
    return {
      period,
      employees: employees.map((employee: { id: number }) => {
        const row = autoByUser.get(employee.id);
        return {
          ...employee,
          resultsAmount: row?.resultsAmount ?? 0,
          eventsAmount: row?.eventsAmount ?? 0,
          attendanceAmount: row?.attendanceAmount ?? 0,
          ledgerAmount: row?.ledgerAmount ?? 0,
          tasksAmount: row?.tasksAmount ?? 0,
          penaltyAmount: row?.penaltyAmount ?? 0,
          kpiAmount: autoTotal(row),
        };
      }),
    };
  }

  /** Xodim o'z oyligi va oylar bo'yicha KPI'sini ko'radi (oxirgi 12 oy). */
  async mine(userId: number, role: string) {
    if (!(KPI_ROLES as readonly string[]).includes(role)) throw new NotFoundException('Sizga KPI berilmaydi.');
    const [user] = await this.dataSource.query(`SELECT COALESCE(monthly_salary, 0)::float8 AS salary FROM users WHERE id = $1`, [userId]);
    const monthlySalary: number = user?.salary ?? 0;
    const auto: Auto[] = await this.dataSource.query(AUTO_KPI_SQL, [userId, null]);
    const months = auto
      .map((row) => ({ ...row, kpiAmount: autoTotal(row), total: monthlySalary + autoTotal(row) }))
      .sort((a, b) => b.period.localeCompare(a.period))
      .slice(0, 12)
      .map(({ userId: _userId, ...rest }) => rest);
    return { monthlySalary, months };
  }

  // ---- "Nimaga KPI beriladi": tayyor ishlar uchun summa ----

  async rules() {
    return this.dataSource.query(
      `SELECT key, role, label, hint, amount, active, sort, levels, updated_at AS "updatedAt" FROM kpi_rules ORDER BY sort, key`,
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

  async updateRule(key: string, dto: UpdateKpiRuleDto) {
    const [rule] = await this.dataSource.query(`SELECT key FROM kpi_rules WHERE key = $1`, [key]);
    if (!rule) throw new NotFoundException('Bunday KPI qoidasi yöq.');
    if (dto.levels !== undefined) {
      if (!key.startsWith('result_')) throw new BadRequestException('Daraja jadvali faqat natija qoidalari uçun.');
      const labels = dto.levels.map((level) => level.label.trim().toLowerCase());
      if (new Set(labels).size !== labels.length) throw new BadRequestException('Darajalar nomi takrorlanmasin.');
    }
    await this.dataSource.query(
      `UPDATE kpi_rules SET amount = $2, active = $3, levels = COALESCE($4::jsonb, levels), updated_at = now() WHERE key = $1`,
      [key, dto.amount, dto.active, dto.levels ? JSON.stringify(dto.levels.map((level) => ({ label: level.label.trim(), amount: level.amount }))) : null],
    );
    return { ok: true };
  }

  // ---- KPI olib qo'yish (jarima) ----

  async penalize(dto: PenalizeKpiDto, scope: FilialScope) {
    const [user] = await this.dataSource.query(`SELECT role FROM users u WHERE id = $1 AND is_active = true AND ${userInScope('u', '$2', scope)}`, [dto.userId, scope.ids]);
    if (!user || !(KPI_ROLES as readonly string[]).includes(user.role)) throw new NotFoundException('Xodim topilmadi yoki unga KPI berilmaydi.');
    const [{ id }] = await this.dataSource.query(`SELECT nextval('kpi_seq')::int AS id`);
    await recordKpi(this.dataSource, { userId: dto.userId, ruleKey: 'penalty', amount: -dto.amount, refType: 'penalty', refId: id, label: dto.reason.trim() });
    return { ok: true };
  }

  /** Xato olib qo'yilgan KPI'ni qaytarish (faqat jarima yozuvi o'chadi, boshqa yozuvlar emas). */
  async removePenalty(entryId: number, scope: FilialScope) {
    const rows = await this.dataSource.query(
      `DELETE FROM kpi_entries k WHERE k.id = $1 AND k.ref_type = 'penalty'
         AND EXISTS (SELECT 1 FROM users u WHERE u.id = k.user_id AND ${userInScope('u', '$2', scope)}) RETURNING k.id`,
      [entryId, scope.ids],
    );
    if (!rows.length) throw new NotFoundException('Bunday olib qöyilgan KPI topilmadi.');
    return { ok: true };
  }

  /**
   * Tarix: KPI qayerdan kelgani (davomat, natija, tadbir, vazifa, yangi yozuvlar). Eng yangisi tepada, oxirgi 200 ta.
   */
  async history(periodParam: string | undefined, userId: number | undefined, scope: FilialScope) {
    const period = periodParam || (await this.currentPeriod());
    this.checkPeriod(period);
    return this.dataSource.query(
      `SELECT * FROM (
         SELECT e.user_id AS "userId", u.full_name AS "userName", e.created_at AS "at",
                  COALESCE(r.label, CASE e.rule_key WHEN 'task' THEN 'Vazifa bajarildi' WHEN 'penalty' THEN 'KPI olib qo‘yildi' ELSE e.rule_key END) AS "source",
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
         AND h."userId" IN (SELECT u.id FROM users u WHERE ${userInScope('u', '$3', scope)})
       ORDER BY h."at" DESC NULLS LAST LIMIT 200`,
      [period, userId ?? null, scope.ids],
    );
  }
}
