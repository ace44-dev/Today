import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { FilialScope } from '../filials/filial-scope.js';
import type { GeneratePayrollDto, HrLeaveCreateDto, LeaveDecisionDto, LeaveRequestDto, PayrollAdjustmentDto } from './dto/payroll.dto.js';
import { computePayroll, leaveDays, type FineKind, type LeaveSpan, type PayrollResult } from './hr-payroll-logic.js';
import { HrProbationService } from './hr-probation.service.js';
import { HrNotifyService } from './hr-notify.service.js';
import { applicationText, examAssignedText, leaveDecisionText, leaveRequestText, suspiciousReasons, suspiciousText } from './hr-notify-logic.js';
import { returnedRows } from '../common/returned-rows.js';

const FULL_NAME = `trim(concat_ws(' ', e.last_name, e.first_name))`;
const MAX_LEAVE_DAYS = 60;

type EmployeeRow = { id: number; hireDate: string | null; workDays: number[] | null };

@Injectable()
export class HrPayrollService {
  constructor(private readonly dataSource: DataSource, private readonly probation: HrProbationService, private readonly notify: HrNotifyService) {}

  private scopeSql(scope: FilialScope, param: string): string {
    return scope.all ? `(e.filial_id = ANY(${param}::int[]) OR e.filial_id IS NULL)` : `e.filial_id = ANY(${param}::int[])`;
  }

  // ---- Ta'til so'rovlari ----

  private validateRange(dto: LeaveRequestDto, today: string, allowPast: boolean) {
    if (dto.dateTo < dto.dateFrom) throw new BadRequestException('Tugash sanasi boshlanishdan oldin bölişi mümkin emas');
    if (!allowPast && dto.dateFrom < today) throw new BadRequestException('Ta‘til sanasi bugundan oldin bölişi mümkin emas');
    if (leaveDays(dto.dateFrom, dto.dateTo) > MAX_LEAVE_DAYS) throw new BadRequestException(`Ta‘til ${MAX_LEAVE_DAYS} kundan oshmasligi kerak`);
  }

  private async assertNoOverlap(employeeId: number, from: string, to: string) {
    const rows = await this.dataSource.query(
      `SELECT 1 FROM hr_leave_requests WHERE employee_id = $1 AND status IN ('pending','approved') AND date_from <= $3 AND date_to >= $2 LIMIT 1`,
      [employeeId, from, to],
    );
    if (rows.length) throw new ConflictException('Bu sanalarda ta‘til so‘rovi allaqachon bor');
  }

  /**
   * Yillik ta'til qoldig'i: sozlangan kunlar − shu yilda tasdiqlangan va kutilayotgan "yillik" ta'til kunlari (yil chegarasiga kesiladi).
   * Kunlar sozlanmagan bo'lsa `quota` null: cheklov yo'q.
   */
  async leaveBalance(employeeId: number, year: number) {
    const pay = await this.probation.resolveForEmployee(employeeId);
    const quota = pay.vacationDaysPerYear.value;
    const rows = (await this.dataSource.query(
      `SELECT status, to_char(date_from, 'YYYY-MM-DD') AS "from", to_char(date_to, 'YYYY-MM-DD') AS "to" FROM hr_leave_requests
        WHERE employee_id = $1 AND kind = 'vacation' AND status IN ('pending','approved') AND date_from <= $3 AND date_to >= $2`,
      [employeeId, `${year}-01-01`, `${year}-12-31`])) as { status: string; from: string; to: string }[];
    let used = 0; let pending = 0;
    for (const r of rows) {
      const days = leaveDays(r.from < `${year}-01-01` ? `${year}-01-01` : r.from, r.to > `${year}-12-31` ? `${year}-12-31` : r.to);
      if (r.status === 'approved') used += days; else pending += days;
    }
    return { year, quota, used, pending, remaining: quota === null ? null : Math.max(0, quota - used - pending) };
  }

  /** Xodim (Mini App) o'z so'rovini yozadi. */
  async createOwn(employeeId: number, dto: LeaveRequestDto, today: string) {
    this.validateRange(dto, today, false);
    await this.assertNoOverlap(employeeId, dto.dateFrom, dto.dateTo);
    if (dto.kind === 'vacation') {
      const year = Number(dto.dateFrom.slice(0, 4));
      const balance = await this.leaveBalance(employeeId, year);
      const days = leaveDays(dto.dateFrom, dto.dateTo);
      if (balance.remaining !== null && days > balance.remaining) {
        throw new BadRequestException(`Yillik ta‘til qoldig‘i yetarli emas: ${balance.remaining} kun qoldi, siz ${days} kun so‘radingiz`);
      }
    }
    const [row] = await this.dataSource.query(
      `INSERT INTO hr_leave_requests (employee_id, kind, date_from, date_to, reason) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [employeeId, dto.kind, dto.dateFrom, dto.dateTo, dto.reason || null],
    );
    void this.announceRequest(employeeId, dto);
    return { id: row.id };
  }

  /** So'rov haqida HR, superadmin va xodim filialining menejeriga xabar. */
  private async announceRequest(employeeId: number, dto: LeaveRequestDto) {
    const [emp] = await this.dataSource.query(
      `SELECT ${FULL_NAME} AS "fullName", e.filial_id AS "filialId", p.name AS "positionName" FROM employees e LEFT JOIN hr_positions p ON p.id = e.position_id WHERE e.id = $1`, [employeeId]);
    if (!emp) return;
    await this.notify.toStaff(leaveRequestText({ fullName: emp.fullName, positionName: emp.positionName, kind: dto.kind, dateFrom: dto.dateFrom, dateTo: dto.dateTo, reason: dto.reason }), { filialId: emp.filialId, managers: true });
  }

  async listOwn(employeeId: number) {
    return this.dataSource.query(
      `SELECT id, kind, to_char(date_from, 'YYYY-MM-DD') AS "dateFrom", to_char(date_to, 'YYYY-MM-DD') AS "dateTo", reason, status,
              decision_note AS "decisionNote", created_at AS "createdAt"
         FROM hr_leave_requests WHERE employee_id = $1 ORDER BY created_at DESC LIMIT 20`,
      [employeeId],
    );
  }

  async cancelOwn(employeeId: number, id: number) {
    const rows = returnedRows(await this.dataSource.query(
      `UPDATE hr_leave_requests SET status = 'cancelled' WHERE id = $1 AND employee_id = $2 AND status = 'pending' RETURNING id`,
      [id, employeeId],
    ));
    if (!rows.length) throw new NotFoundException('So‘rov topilmadi yoki allaqachon ko‘rib chiqilgan');
    return { id };
  }

  async listAll(scope: FilialScope, status?: string, filialId?: number) {
    if (filialId && !scope.ids.includes(filialId)) throw new NotFoundException('Filial topilmadi');
    const ids = filialId ? [filialId] : scope.ids;
    const rows = await this.dataSource.query(
      `SELECT l.id, l.employee_id AS "employeeId", ${FULL_NAME} AS "fullName", f.name AS "filialName", p.name AS "positionName",
              l.kind, to_char(l.date_from, 'YYYY-MM-DD') AS "dateFrom", to_char(l.date_to, 'YYYY-MM-DD') AS "dateTo",
              (l.date_to - l.date_from + 1) AS days, l.reason, l.status, l.decision_note AS "decisionNote", l.created_at AS "createdAt"
         FROM hr_leave_requests l
         JOIN employees e ON e.id = l.employee_id
         LEFT JOIN filials f ON f.id = e.filial_id
         LEFT JOIN hr_positions p ON p.id = e.position_id
        WHERE ${this.scopeSql(scope, '$1')} AND ($2::text IS NULL OR l.status = $2)
        ORDER BY (l.status = 'pending') DESC, l.date_from DESC LIMIT 300`,
      [ids, status || null],
    );
    const counts = await this.dataSource.query(
      `SELECT l.status, count(*)::int AS n FROM hr_leave_requests l JOIN employees e ON e.id = l.employee_id
        WHERE ${this.scopeSql(scope, '$1')} GROUP BY l.status`, [ids]);
    return { items: rows, counts: Object.fromEntries(counts.map((c: { status: string; n: number }) => [c.status, c.n])) };
  }

  async decide(id: number, dto: LeaveDecisionDto, userId: number, scope: FilialScope) {
    const rows = returnedRows(await this.dataSource.query(
      `UPDATE hr_leave_requests l SET status = $2, decided_by = $3, decided_at = now(), decision_note = $4
         FROM employees e WHERE l.id = $1 AND e.id = l.employee_id AND ${this.scopeSql(scope, '$5')} AND l.status = 'pending'
       RETURNING l.id, l.employee_id AS "employeeId", l.kind, to_char(l.date_from, 'YYYY-MM-DD') AS "dateFrom", to_char(l.date_to, 'YYYY-MM-DD') AS "dateTo"`,
      [id, dto.decision, userId, dto.note || null, scope.ids],
    ));
    if (!rows.length) throw new NotFoundException('So‘rov topilmadi yoki allaqachon ko‘rib chiqilgan');
    const leave = rows[0] as { employeeId: number; kind: string; dateFrom: string; dateTo: string };
    void this.notify.toEmployees([leave.employeeId], leaveDecisionText({ kind: leave.kind, dateFrom: leave.dateFrom, dateTo: leave.dateTo, decision: dto.decision, note: dto.note }));
    return { id, status: dto.decision };
  }

  /** HR xodim nomidan ta'til yozadi: darhol tasdiqlangan. */
  async createByHr(dto: HrLeaveCreateDto, userId: number, scope: FilialScope, today: string) {
    const emp = await this.dataSource.query(`SELECT e.id FROM employees e WHERE e.id = $1 AND ${this.scopeSql(scope, '$2')}`, [dto.employeeId, scope.ids]);
    if (!emp.length) throw new NotFoundException('Xodim topilmadi');
    this.validateRange(dto, today, true);
    await this.assertNoOverlap(dto.employeeId, dto.dateFrom, dto.dateTo);
    const [row] = await this.dataSource.query(
      `INSERT INTO hr_leave_requests (employee_id, kind, date_from, date_to, reason, status, decided_by, decided_at)
       VALUES ($1, $2, $3, $4, $5, 'approved', $6, now()) RETURNING id`,
      [dto.employeeId, dto.kind, dto.dateFrom, dto.dateTo, dto.reason || null, userId],
    );
    return { id: row.id };
  }

  // ---- Oylik hisob ----

  private async approvedLeaves(employeeId: number, month: string): Promise<LeaveSpan[]> {
    const rows = await this.dataSource.query(
      `SELECT to_char(date_from, 'YYYY-MM-DD') AS "from", to_char(date_to, 'YYYY-MM-DD') AS "to", kind
         FROM hr_leave_requests
        WHERE employee_id = $1 AND status = 'approved'
          AND date_from <= (($2 || '-01')::date + interval '1 month' - interval '1 day') AND date_to >= ($2 || '-01')::date`,
      [employeeId, month],
    );
    return rows as LeaveSpan[];
  }

  /** Oyni hisoblab, har faol xodim uchun qoralama yozadi. Tasdiqlangan va to'langanlarga tegilmaydi. */
  async generate(dto: GeneratePayrollDto, scope: FilialScope, today: string) {
    if (dto.filialId && !scope.ids.includes(dto.filialId)) throw new NotFoundException('Filial topilmadi');
    const ids = dto.filialId ? [dto.filialId] : scope.ids;
    const employees = await this.dataSource.query(
      `SELECT e.id, to_char(e.hire_date, 'YYYY-MM-DD') AS "hireDate", s.work_days AS "workDays"
         FROM employees e LEFT JOIN hr_shifts s ON s.id = e.shift_id AND s.is_active
        WHERE ${this.scopeSql(scope, '$1')} AND e.status IN ('active', 'leave')`,
      [ids],
    );
    let created = 0;
    let skipped = 0;
    for (const emp of employees as EmployeeRow[]) {
      if (await this.recalc(emp, dto.month, today)) created += 1; else skipped += 1;
    }
    return { month: dto.month, calculated: created, skipped };
  }

  /** Bitta xodim hisobini qayta hisoblaydi. Tasdiqlangan yoki to'langan bo'lsa false qaytaradi. */
  private async recalc(emp: EmployeeRow, month: string, today: string): Promise<boolean> {
    const exists = await this.dataSource.query(`SELECT id, status FROM hr_payroll WHERE employee_id = $1 AND month = $2`, [emp.id, month]);
    if (exists.length && exists[0].status !== 'draft') return false;
    const pay = await this.probation.resolveForEmployee(emp.id);
    const attendance = await this.dataSource.query(
      `SELECT to_char(work_date, 'YYYY-MM-DD') AS date, min(check_in_at) AS "checkInAt", max(late_min) AS "lateMin"
         FROM hr_attendance WHERE employee_id = $1 AND to_char(work_date, 'YYYY-MM') = $2 AND review_status <> 'rejected'
         GROUP BY work_date`,
      [emp.id, month],
    );
    const adjustments = exists.length
      ? await this.dataSource.query(`SELECT kind, amount::float8 AS amount FROM hr_payroll_adjustments WHERE payroll_id = $1`, [exists[0].id])
      : [];
    const [advance] = await this.dataSource.query(
      `SELECT COALESCE(sum(amount), 0)::float8 AS total FROM hr_probation_payments
        WHERE employee_id = $1 AND (deducted_month IS NULL OR to_char(deducted_month, 'YYYY-MM') = $2)`,
      [emp.id, month],
    );
    const base = pay.monthlySalary.value ?? 0;
    // Jarimalar hammaga bitta: faqat umumiy sozlamadan olinadi.
    const [fineCfg] = await this.dataSource.query(
      `SELECT late_penalty_per_min::float8 AS "perMin", late_free_min AS "freeMin", late_penalty_per_time::float8 AS "perTime",
              leave_free_days_month AS "leaveFree", leave_penalty_per_day::float8 AS "leavePerDay", exam_min_percent AS "examMin",
              exam_penalty::float8 AS "examPenalty", absent_penalty_per_day::float8 AS "absentPerDay",
              course_exam_penalty::float8 AS "coursePenalty"
         FROM hr_pay_settings WHERE scope = 'global' LIMIT 1`);
    const cfg = (fineCfg ?? {}) as Record<string, number | null>;
    const waived = (await this.dataSource.query(
      `SELECT kind FROM hr_fines WHERE employee_id = $1 AND month = $2 AND cancelled_at IS NOT NULL`, [emp.id, month],
    )).map((r: { kind: FineKind }) => r.kind);
    // Past natija: rasmiy imtihon (mashq emas, baholangan) yoki davriy/qabul testi shu oyda belgilangan foizdan past.
    const minPercent = cfg.examMin ?? null;
    const [fails] = minPercent == null ? [{ n: 0 }] : await this.dataSource.query(
      `SELECT (SELECT count(*) FROM hr_exam_attempts WHERE employee_id = $1 AND NOT practice AND NOT needs_grading AND max_score > 0
                 AND to_char(submitted_at, 'YYYY-MM') = $2 AND score * 100.0 / max_score < $3)
            + (SELECT count(*) FROM hr_tests WHERE employee_id = $1 AND status = 'done' AND percent IS NOT NULL
                 AND to_char(finished_at, 'YYYY-MM') = $2 AND percent < $3) AS n`,
      [emp.id, month, minPercent],
    );
    // Kurs yakuniy imtihoni: shu oydagi imtihonda o'tolmagan yoki topshirmagan (bir urinish).
    const [courseFails] = await this.dataSource.query(
      `SELECT count(*)::int AS n FROM hr_guide_exam_takers t JOIN hr_guide_exams x ON x.id = t.exam_id
        WHERE t.employee_id = $1 AND x.status = 'scheduled' AND to_char(x.exam_date, 'YYYY-MM') = $2
          AND (t.status = 'missed' OR (t.status = 'done' AND t.passed = false))`,
      [emp.id, month],
    );
    const result = computePayroll({
      month, today, base, workDays: emp.workDays, since: emp.hireDate,
      presentDates: attendance.filter((a: { checkInAt: string | null }) => a.checkInAt).map((a: { date: string }) => a.date),
      lateMinutes: attendance.reduce((sum: number, a: { lateMin: number }) => sum + (a.lateMin || 0), 0),
      // Bepul daqiqa yo'q: kechikishning har daqiqasi hisoblanadi.
      latePenaltyPerMin: cfg.perMin ?? 0, lateFreeMin: 0,
      lateTimes: attendance.filter((a: { lateMin: number }) => (a.lateMin || 0) > 0).length, latePenaltyPerTime: cfg.perTime ?? 0,
      leaveFreeDays: cfg.leaveFree ?? null, leavePenaltyPerDay: cfg.leavePerDay ?? 0,
      examFails: Number(fails?.n ?? 0), examPenalty: cfg.examPenalty ?? 0, absentPenaltyPerDay: cfg.absentPerDay ?? 0, waived,
      courseFails: Number(courseFails?.n ?? 0), coursePenalty: cfg.coursePenalty ?? 0,
      leaves: await this.approvedLeaves(emp.id, month), probationDeduction: advance.total, adjustments,
    });
    await this.dataSource.query(
      `INSERT INTO hr_payroll (employee_id, month, base, planned_days, present_days, paid_leave_days, unpaid_leave_days, absent_days, late_min,
                               day_rate, absent_deduction, unpaid_deduction, late_deduction, probation_deduction, adjustments_total, net,
                               late_times, leave_extra_days, leave_fine, exam_fails, exam_fine, absent_fine, course_fails, course_fine)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)
       ON CONFLICT (employee_id, month) DO UPDATE SET base = EXCLUDED.base, planned_days = EXCLUDED.planned_days,
         present_days = EXCLUDED.present_days, paid_leave_days = EXCLUDED.paid_leave_days, unpaid_leave_days = EXCLUDED.unpaid_leave_days,
         absent_days = EXCLUDED.absent_days, late_min = EXCLUDED.late_min, day_rate = EXCLUDED.day_rate,
         absent_deduction = EXCLUDED.absent_deduction, unpaid_deduction = EXCLUDED.unpaid_deduction, late_deduction = EXCLUDED.late_deduction,
         probation_deduction = EXCLUDED.probation_deduction, adjustments_total = EXCLUDED.adjustments_total, net = EXCLUDED.net,
         late_times = EXCLUDED.late_times, leave_extra_days = EXCLUDED.leave_extra_days, leave_fine = EXCLUDED.leave_fine,
         exam_fails = EXCLUDED.exam_fails, exam_fine = EXCLUDED.exam_fine, absent_fine = EXCLUDED.absent_fine,
         course_fails = EXCLUDED.course_fails, course_fine = EXCLUDED.course_fine, updated_at = now()`,
      [emp.id, month, base, result.planned, result.present, result.paidLeave, result.unpaidLeave, result.absent,
        result.lateMin, result.dayRate, result.absentDeduction, result.unpaidDeduction, result.lateDeduction, result.probationDeduction, result.adjustmentsTotal, result.net,
        result.lateTimes, result.leaveExtraDays, result.leaveFine, result.examFails, result.examFine, result.absentFine, result.courseFails, result.courseFine],
    );
    await this.saveFines(emp.id, month, result);
    return true;
  }

  /** Jarimalar tarixini yangilaydi: summa 0 bo'lgan va bekor qilinmagan yozuv olib tashlanadi, bekor qilingani saqlanadi. */
  private async saveFines(employeeId: number, month: string, result: PayrollResult) {
    const details: Record<FineKind, string> = {
      late: `${result.lateTimes} marta, jami ${result.lateMin} daqiqa kech qoldi`,
      leave: `${result.leaveExtraDays} kun ruxsat etilgandan ortiq ta'til`,
      exam: `${result.examFails} ta imtihon yoki test belgilangan natijadan past`,
      absent: `${result.absent} kun ruxsatsiz kelmadi`,
      course: `${result.courseFails} ta kurs imtihonidan ötolmadi yoki topşirmadi`,
    };
    for (const kind of Object.keys(result.fines) as FineKind[]) {
      const amount = result.fines[kind];
      if (amount > 0) {
        await this.dataSource.query(
          `INSERT INTO hr_fines (employee_id, month, kind, amount, details) VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (employee_id, month, kind) DO UPDATE SET amount = EXCLUDED.amount, details = EXCLUDED.details, updated_at = now()`,
          [employeeId, month, kind, amount, details[kind]]);
      } else {
        await this.dataSource.query(`DELETE FROM hr_fines WHERE employee_id = $1 AND month = $2 AND kind = $3 AND cancelled_at IS NULL`, [employeeId, month, kind]);
      }
    }
  }

  /** Jarimalar tarixi (superadmin). */
  async listFines(scope: FilialScope, month?: string) {
    const rows = await this.dataSource.query(
      `SELECT f.id, f.employee_id AS "employeeId", trim(concat_ws(' ', e.last_name, e.first_name)) AS "fullName",
              p.name AS "positionName", fl.name AS "filialName", f.month, f.kind, f.amount::float8 AS amount, f.details,
              f.cancelled_at AS "cancelledAt", f.cancel_reason AS "cancelReason", u.full_name AS "cancelledBy",
              COALESCE(r.status, 'draft') AS "payrollStatus"
         FROM hr_fines f JOIN employees e ON e.id = f.employee_id
         LEFT JOIN hr_positions p ON p.id = e.position_id LEFT JOIN filials fl ON fl.id = e.filial_id
         LEFT JOIN users u ON u.id = f.cancelled_by
         LEFT JOIN hr_payroll r ON r.employee_id = f.employee_id AND r.month = f.month
        WHERE ${this.scopeSql(scope, '$1')} AND ($2::text IS NULL OR f.month = $2)
        ORDER BY f.month DESC, "fullName", f.kind`,
      [scope.ids, month ?? null]);
    return rows;
  }

  /** Nohaq jarimani bekor qiladi yoki qaytaradi; oylik qoralama bo'lsa qayta hisoblanadi. */
  async setFineCancelled(id: number, cancel: boolean, reason: string | null, userId: number, scope: FilialScope, today: string) {
    const [fine] = await this.dataSource.query(
      `SELECT f.employee_id AS "employeeId", f.month, COALESCE(r.status, 'draft') AS status
         FROM hr_fines f JOIN employees e ON e.id = f.employee_id
         LEFT JOIN hr_payroll r ON r.employee_id = f.employee_id AND r.month = f.month
        WHERE f.id = $1 AND ${this.scopeSql(scope, '$2')}`, [id, scope.ids]);
    if (!fine) throw new NotFoundException('Jarima topilmadi');
    if (fine.status !== 'draft') throw new ConflictException('Bu oy oyligi tasdiqlangan: jarimani endi özgartirib bölmaydi');
    if (cancel && !reason?.trim()) throw new BadRequestException('Bekor qiliş sababini yozing');
    await this.dataSource.query(
      cancel
        ? `UPDATE hr_fines SET cancelled_at = now(), cancelled_by = $2, cancel_reason = $3, updated_at = now() WHERE id = $1`
        : `UPDATE hr_fines SET cancelled_at = NULL, cancelled_by = NULL, cancel_reason = NULL, updated_at = now() WHERE id = $1`,
      cancel ? [id, userId, reason!.trim().slice(0, 300)] : [id]);
    await this.recalcEmployee(fine.employeeId as number, fine.month as string, today);
    return { ok: true };
  }

  private async recalcEmployee(employeeId: number, month: string, today: string) {
    const [emp] = await this.dataSource.query(
      `SELECT e.id, to_char(e.hire_date, 'YYYY-MM-DD') AS "hireDate", s.work_days AS "workDays"
         FROM employees e LEFT JOIN hr_shifts s ON s.id = e.shift_id AND s.is_active WHERE e.id = $1`, [employeeId]);
    if (emp) await this.recalc(emp as EmployeeRow, month, today);
  }

  async list(month: string, scope: FilialScope, filialId?: number) {
    if (filialId && !scope.ids.includes(filialId)) throw new NotFoundException('Filial topilmadi');
    const ids = filialId ? [filialId] : scope.ids;
    const items = await this.dataSource.query(
      `SELECT r.id, r.employee_id AS "employeeId", ${FULL_NAME} AS "fullName", f.name AS "filialName", p.name AS "positionName",
              r.base::float8 AS base, r.planned_days AS "plannedDays", r.present_days AS "presentDays", r.paid_leave_days AS "paidLeaveDays",
              r.unpaid_leave_days AS "unpaidLeaveDays", r.absent_days AS "absentDays", r.late_min AS "lateMin", r.day_rate::float8 AS "dayRate",
              r.late_times AS "lateTimes", r.leave_extra_days AS "leaveExtraDays", r.leave_fine::float8 AS "leaveFine", r.exam_fails AS "examFails", r.exam_fine::float8 AS "examFine", course_fine::float8 AS "courseFine", course_fails AS "courseFails", r.absent_fine::float8 AS "absentFine", r.absent_deduction::float8 AS "absentDeduction", r.unpaid_deduction::float8 AS "unpaidDeduction", r.late_deduction::float8 AS "lateDeduction",
              r.probation_deduction::float8 AS "probationDeduction", r.adjustments_total::float8 AS "adjustmentsTotal",
              r.net::float8 AS net, r.status, r.paid_at AS "paidAt"
         FROM hr_payroll r JOIN employees e ON e.id = r.employee_id
         LEFT JOIN filials f ON f.id = e.filial_id LEFT JOIN hr_positions p ON p.id = e.position_id
        WHERE r.month = $2 AND ${this.scopeSql(scope, '$1')} ORDER BY "fullName"`,
      [ids, month],
    );
    const sum = (key: string) => items.reduce((s: number, r: Record<string, number>) => s + (r[key] || 0), 0);
    return { month, items, totals: { base: sum('base'), net: sum('net'), deductions: sum('leaveFine') + sum('examFine') + sum('courseFine') + sum('absentFine') + sum('absentDeduction') + sum('unpaidDeduction') + sum('lateDeduction') + sum('probationDeduction') } };
  }

  async detail(id: number, scope: FilialScope) {
    const [row] = await this.dataSource.query(
      `SELECT r.id, r.status, r.month FROM hr_payroll r JOIN employees e ON e.id = r.employee_id WHERE r.id = $1 AND ${this.scopeSql(scope, '$2')}`,
      [id, scope.ids],
    );
    if (!row) throw new NotFoundException('Hisob topilmadi');
    const adjustments = await this.dataSource.query(
      `SELECT id, kind, amount::float8 AS amount, note, created_at AS "createdAt" FROM hr_payroll_adjustments WHERE payroll_id = $1 ORDER BY id`, [id]);
    return { ...row, adjustments };
  }

  private async draftOf(id: number, scope: FilialScope) {
    const [row] = await this.dataSource.query(
      `SELECT r.id, r.status, r.month, r.employee_id AS "employeeId" FROM hr_payroll r JOIN employees e ON e.id = r.employee_id
        WHERE r.id = $1 AND ${this.scopeSql(scope, '$2')}`, [id, scope.ids]);
    if (!row) throw new NotFoundException('Hisob topilmadi');
    if (row.status !== 'draft') throw new ConflictException('Tasdiqlangan hisobni o‘zgartirib bö‘lmaydi');
    return row as { id: number; status: string; month: string; employeeId: number };
  }

  async addAdjustment(id: number, dto: PayrollAdjustmentDto, userId: number, scope: FilialScope, today: string) {
    const row = await this.draftOf(id, scope);
    await this.dataSource.query(`INSERT INTO hr_payroll_adjustments (payroll_id, kind, amount, note, created_by) VALUES ($1,$2,$3,$4,$5)`,
      [id, dto.kind, dto.amount, dto.note, userId]);
    await this.recalcEmployee(row.employeeId, row.month, today);
    return this.detail(id, scope);
  }

  async removeAdjustment(id: number, adjustmentId: number, scope: FilialScope, today: string) {
    const row = await this.draftOf(id, scope);
    const rows = returnedRows(await this.dataSource.query(`DELETE FROM hr_payroll_adjustments WHERE id = $1 AND payroll_id = $2 RETURNING id`, [adjustmentId, id]));
    if (!rows.length) throw new NotFoundException('Yozuv topilmadi');
    await this.recalcEmployee(row.employeeId, row.month, today);
    return this.detail(id, scope);
  }

  /** Tasdiqlash: sinov avanslari shu oyga bog'lanadi (keyingi oyda qayta ushlanmaydi). */
  async approve(id: number, userId: number, scope: FilialScope) {
    const row = await this.draftOf(id, scope);
    await this.dataSource.transaction(async (m) => {
      await m.query(`UPDATE hr_payroll SET status = 'approved', approved_by = $2, approved_at = now(), updated_at = now() WHERE id = $1`, [id, userId]);
      await m.query(
        `UPDATE hr_probation_payments SET deducted_month = ($2 || '-01')::date WHERE employee_id = $1 AND deducted_month IS NULL`,
        [row.employeeId, row.month],
      );
    });
    return { id, status: 'approved' };
  }

  async pay(id: number, scope: FilialScope) {
    const rows = returnedRows(await this.dataSource.query(
      `UPDATE hr_payroll r SET status = 'paid', paid_at = now(), updated_at = now()
         FROM employees e WHERE r.id = $1 AND e.id = r.employee_id AND ${this.scopeSql(scope, '$2')} AND r.status = 'approved' RETURNING r.id`,
      [id, scope.ids],
    ));
    if (!rows.length) throw new ConflictException('Hisob topilmadi yoki tasdiqlanmagan');
    return { id, status: 'paid' };
  }

  /** Xodimning o'z oylik varaqasi: oxirgi tasdiqlangan hisob. */
  async myLatest(employeeId: number) {
    const [row] = await this.dataSource.query(
      `SELECT month, base::float8 AS base, present_days AS "presentDays", planned_days AS "plannedDays", absent_days AS "absentDays",
              paid_leave_days AS "paidLeaveDays", unpaid_leave_days AS "unpaidLeaveDays", absent_deduction::float8 AS "absentDeduction",
              unpaid_deduction::float8 AS "unpaidDeduction", late_deduction::float8 AS "lateDeduction", late_min AS "lateMin",
              late_times AS "lateTimes", leave_extra_days AS "leaveExtraDays", leave_fine::float8 AS "leaveFine", exam_fails AS "examFails", exam_fine::float8 AS "examFine", course_fine::float8 AS "courseFine", course_fails AS "courseFails", absent_fine::float8 AS "absentFine", probation_deduction::float8 AS "probationDeduction",
              adjustments_total::float8 AS "adjustmentsTotal", net::float8 AS net, status
         FROM hr_payroll WHERE employee_id = $1 AND status IN ('approved','paid') ORDER BY month DESC LIMIT 1`,
      [employeeId],
    );
    return row ?? null;
  }
}
