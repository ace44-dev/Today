import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { KPI_ROLES, PERIOD_PATTERN, type SetKpiRatingDto, type SetSalaryDto, type UpdateKpiSettingsDto } from './kpi.dto.js';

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
    SELECT a.teacher_id, to_char(GREATEST(e.completed_at, COALESCE(a.restored_at, e.completed_at)) AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM'), 'events', r.kpi * 1000
      FROM event_assignments a
      JOIN events e ON e.id = a.event_id
      JOIN event_roles r ON r.id = a.role_id
      WHERE e.status = 'completed' AND e.completed_at IS NOT NULL AND a.attended
  )
  SELECT user_id AS "userId", period,
         COALESCE(sum(amount) FILTER (WHERE source = 'results'), 0)::int AS "resultsAmount",
         COALESCE(sum(amount) FILTER (WHERE source = 'events'), 0)::int AS "eventsAmount",
         COALESCE(sum(amount) FILTER (WHERE source = 'attendance'), 0)::int AS "attendanceAmount"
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
    const auto: { userId: number; resultsAmount: number; eventsAmount: number; attendanceAmount: number }[] = await this.dataSource.query(AUTO_KPI_SQL, [null, period]);
    const autoByUser = new Map(auto.map((row) => [row.userId, row]));
    return {
      period,
      settings,
      employees: employees.map((employee: { id: number }) => ({
        ...employee,
        resultsAmount: autoByUser.get(employee.id)?.resultsAmount ?? 0,
        eventsAmount: autoByUser.get(employee.id)?.eventsAmount ?? 0,
        attendanceAmount: autoByUser.get(employee.id)?.attendanceAmount ?? 0,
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
    const auto: { period: string; resultsAmount: number; eventsAmount: number; attendanceAmount: number }[] = await this.dataSource.query(AUTO_KPI_SQL, [userId, null]);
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
      return { period, rating: rating?.rating ?? null, note: rating?.note ?? '', baseSalary, amount, resultsAmount, eventsAmount, attendanceAmount, total: baseSalary + amount + resultsAmount + eventsAmount + attendanceAmount };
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
}
