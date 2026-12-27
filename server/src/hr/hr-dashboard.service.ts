import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { FilialScope } from '../filials/filial-scope.js';
import { tashkentClock } from './hr-attendance-logic.js';
import { HrAttendanceService } from './hr-attendance.service.js';

const NAME = `trim(concat_ws(' ', e.last_name, e.first_name))`;
const TOP = 8;

/** HR bosh sahifasi: bugungi holat, kutilayotgan ishlar va yaqin sanalar bitta so'rovda. */
@Injectable()
export class HrDashboardService {
  constructor(private readonly dataSource: DataSource, private readonly attendance: HrAttendanceService) {}

  async overview(scope: FilialScope, filialId?: number, now = new Date()) {
    if (filialId && !scope.ids.includes(filialId)) throw new NotFoundException('Filial topilmadi');
    const ids = filialId ? [filialId] : scope.ids;
    const today = tashkentClock(now).date;
    const day = await this.attendance.day(today, scope, filialId, now);
    // Barcha filiallar tanlangan bo'lsa markaz (filialsiz) xodimlari ham hisoblanadi: Xodimlar ro'yxati bilan bir xil son.
    const withCenter = scope.all && !filialId;
    const mine = (alias: string) => withCenter ? `(${alias}.filial_id = ANY($1::int[]) OR ${alias}.filial_id IS NULL)` : `${alias}.filial_id = ANY($1::int[])`;

    const [leavePending, leaveUpcoming, applications, probation, grading, assignments, birthdays, people, noFace, examsPending] = await Promise.all([
      this.dataSource.query(`SELECT count(*)::int AS n FROM hr_leave_requests l JOIN employees e ON e.id = l.employee_id WHERE l.status = 'pending' AND ${mine('e')}`, [ids]),
      this.dataSource.query(
        `SELECT l.id, ${NAME} AS "fullName", l.kind, to_char(l.date_from, 'YYYY-MM-DD') AS "dateFrom", to_char(l.date_to, 'YYYY-MM-DD') AS "dateTo"
           FROM hr_leave_requests l JOIN employees e ON e.id = l.employee_id
          WHERE l.status = 'approved' AND ${mine('e')} AND l.date_to >= $2::date AND l.date_from <= $2::date + 7
          ORDER BY l.date_from LIMIT ${TOP}`, [ids, today]),
      this.dataSource.query(`SELECT count(*)::int AS n FROM hr_applications WHERE status = 'new' AND filial_id = ANY($1::int[])`, [ids]),
      this.dataSource.query(
        `SELECT e.id AS "employeeId", ${NAME} AS "fullName", p.name AS "positionName", pr.days,
                (SELECT count(*)::int FROM hr_probation_payments x WHERE x.probation_id = pr.id) AS "paidDays"
           FROM hr_probations pr JOIN employees e ON e.id = pr.employee_id LEFT JOIN hr_positions p ON p.id = e.position_id
          WHERE pr.status = 'active' AND e.status = 'probation' AND ${mine('e')} ORDER BY pr.start_date LIMIT ${TOP}`, [ids]),
      this.dataSource.query(`SELECT count(*)::int AS n FROM hr_tests t JOIN employees e ON e.id = t.employee_id WHERE t.status = 'grading' AND ${mine('e')}`, [ids]),
      this.dataSource.query(`SELECT count(*)::int AS n FROM hr_test_assignments a JOIN employees e ON e.id = a.employee_id WHERE a.status = 'pending' AND ${mine('e')}`, [ids]),
      this.dataSource.query(
        `WITH b AS (
           SELECT e.id, ${NAME} AS "fullName", e.birth_date,
                  CASE WHEN (e.birth_date + make_interval(years => extract(year FROM age($2::date, e.birth_date))::int))::date >= $2::date
                       THEN (e.birth_date + make_interval(years => extract(year FROM age($2::date, e.birth_date))::int))::date
                       ELSE (e.birth_date + make_interval(years => extract(year FROM age($2::date, e.birth_date))::int + 1))::date END AS next_date
             FROM employees e WHERE e.birth_date IS NOT NULL AND e.status IN ('active', 'probation', 'leave') AND ${mine('e')})
         SELECT id AS "employeeId", "fullName", to_char(next_date, 'YYYY-MM-DD') AS date, (next_date - $2::date)::int AS "inDays",
                extract(year FROM age(next_date, birth_date))::int AS turns
           FROM b WHERE next_date - $2::date <= 7 ORDER BY next_date, "fullName" LIMIT ${TOP}`, [ids, today]),
      this.dataSource.query(`SELECT status, count(*)::int AS n FROM employees e WHERE ${mine('e')} AND status <> 'dismissed' GROUP BY status`, [ids]),
      this.dataSource.query(`SELECT count(*)::int AS n FROM employees e WHERE ${mine('e')} AND status IN ('active', 'probation') AND face_embeddings IS NULL`, [ids]),
      // Tayinlangan, hali topshirilmagan oylik fan imtihonlari (vaqti tugaganlari "kirmadi" bo'ladi, sanalmaydi).
      this.dataSource.query(
        `SELECT count(*)::int AS n FROM hr_exam_assignments a JOIN employees e ON e.id = a.employee_id LEFT JOIN hr_exam_sessions s ON s.id = a.session_id
          WHERE a.status IN ('pending', 'started') AND (s.id IS NULL OR s.ends_at >= now()) AND ${mine('e')}`, [ids]),
    ]);

    const byStatus = Object.fromEntries((people as { status: string; n: number }[]).map((r) => [r.status, r.n]));
    const pick = (status: string) => day.items.filter((i: { dayStatus: string }) => i.dayStatus === status).slice(0, TOP).map((i: { id: number; fullName: string; positionName: string | null; filialName: string | null; startTime: string | null; lateMin: number | null; checkInAt: string | null }) =>
      ({ employeeId: i.id, fullName: i.fullName, positionName: i.positionName, filialName: i.filialName, startTime: i.startTime, lateMin: i.lateMin, checkInAt: i.checkInAt }));
    return {
      date: today,
      attendance: { summary: day.summary, late: pick('late'), absent: pick('absent') },
      leaves: { pending: leavePending[0].n as number, upcoming: leaveUpcoming },
      applications: { new: applications[0].n as number },
      probation,
      tests: { grading: grading[0].n as number, pendingAssignments: assignments[0].n as number, examsPending: examsPending[0].n as number },
      birthdays,
      noFace: noFace[0].n as number,
      employees: { total: Object.values(byStatus).reduce((a, b) => a + b, 0), active: byStatus.active ?? 0, probation: byStatus.probation ?? 0, leave: byStatus.leave ?? 0 },
    };
  }
}
