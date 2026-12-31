import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { FilialScope } from '../filials/filial-scope.js';
import type { GeneratePayrollDto, HrLeaveCreateDto, LeaveDecisionDto, LeaveRequestDto, PayrollAdjustmentDto } from './dto/payroll.dto.js';
import { computePayroll, leaveDays, type FineKind, type LeaveSpan, type PayrollResult } from './hr-payroll-logic.js';
import { HrProbationService } from './hr-probation.service.js';
import { HrNotifyService } from './hr-notify.service.js';
import { applicationText, examAssignedText, leaveDecisionText, leaveManagerApprovedText, leaveRequestText, suspiciousReasons, suspiciousText } from './hr-notify-logic.js';
import { returnedRows } from '../common/returned-rows.js';
import { fineIncreases, fineMessage, type FineIncrease } from './hr-fine-notify.js';

const FULL_NAME = `trim(concat_ws(' ', e.last_name, e.first_name))`;
const MAX_LEAVE_DAYS = 60;
/** Soatlik ruxsatlar: bir kunlik, vaqt bilan; oylikda ta'til kuni hisoblanmaydi. */
const TIME_KINDS: string[] = ['early_leave', 'late_arrival'];
const sumOf = (rows: Record<string, unknown>[], key: string) => rows.reduce((s, r) => s + (Number(r[key]) || 0), 0);

type EmployeeRow = { id: number; hireDate: string | null; workDays: number[] | null };

/**
 * Oylik qaysi kundan hisoblanadi: ishga qabul sanasi yoki undan oldingi oxirgi sinov davri boshlanishi
 * (ishga olingan yoki hozirgi davr). Yiqilgan eski davrlar sanalmaydi: oradagi kunlar ishlanmagan.
 */
export const EMPLOYEE_SINCE_SQL = `to_char(LEAST(e.hire_date, (SELECT pr.start_date FROM hr_probations pr WHERE pr.employee_id = e.id AND pr.status IN ('hired', 'active') ORDER BY pr.round DESC LIMIT 1)), 'YYYY-MM-DD')`;

@Injectable()
export class HrPayrollService {
  constructor(private readonly dataSource: DataSource, private readonly probation: HrProbationService, private readonly notify: HrNotifyService) {}

  private scopeSql(scope: FilialScope, param: string): string {
    return scope.all ? `(e.filial_id = ANY(${param}::int[]) OR e.filial_id IS NULL)` : `e.filial_id = ANY(${param}::int[])`;
  }

  // ---- Ta'til so'rovlari ----

  private validateRange(dto: LeaveRequestDto, today: string, allowPast: boolean) {
    if (TIME_KINDS.includes(dto.kind)) {
      if (dto.dateTo !== dto.dateFrom) throw new BadRequestException('Erta ketiş yoki kech keliş faqat bir kun uçun so‘raladi');
      if (!dto.timeAt) throw new BadRequestException(dto.kind === 'early_leave' ? 'Soat nechada ketişingizni kiriting' : 'Soat nechada kelişingizni kiriting');
    }
    if (dto.dateTo < dto.dateFrom) throw new BadRequestException('Tugash sanasi boshlanishdan oldin bölişi mümkin emas');
    if (!allowPast && dto.dateFrom < today) throw new BadRequestException('Ta‘til sanasi bugundan oldin bölişi mümkin emas');
    if (leaveDays(dto.dateFrom, dto.dateTo) > MAX_LEAVE_DAYS) throw new BadRequestException(`Ta‘til ${MAX_LEAVE_DAYS} kundan oshmasligi kerak`);
  }

  /** Kunlik ta'tillar o'zaro, soatlik ruxsatlar esa faqat shu turdagi so'rov bilan to'qnashadi. */
  private async assertNoOverlap(employeeId: number, from: string, to: string, kind: string) {
    const timeKind = TIME_KINDS.includes(kind);
    const rows = await this.dataSource.query(
      `SELECT 1 FROM hr_leave_requests WHERE employee_id = $1 AND status IN ('pending','approved') AND date_from <= $3 AND date_to >= $2
         AND (CASE WHEN $4::boolean THEN kind = $5 ELSE kind NOT IN ('early_leave','late_arrival') END) LIMIT 1`,
      [employeeId, from, to, timeKind, kind],
    );
    if (rows.length) throw new ConflictException(timeKind ? 'Shu kunga bunday ruxsat so‘rovi allaqachon bor' : 'Bu sanalarda ta‘til so‘rovi allaqachon bor');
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
    await this.assertNoOverlap(employeeId, dto.dateFrom, dto.dateTo, dto.kind);
    if (dto.kind === 'vacation') {
      const year = Number(dto.dateFrom.slice(0, 4));
      const balance = await this.leaveBalance(employeeId, year);
      const days = leaveDays(dto.dateFrom, dto.dateTo);
      if (balance.remaining !== null && days > balance.remaining) {
        throw new BadRequestException(`Yillik ta‘til qoldig‘i yetarli emas: ${balance.remaining} kun qoldi, siz ${days} kun so‘radingiz`);
      }
    }
    const [row] = await this.dataSource.query(
      `INSERT INTO hr_leave_requests (employee_id, kind, date_from, date_to, reason, time_at, manager_status) VALUES ($1, $2, $3, $4, $5, $6, 'pending') RETURNING id`,
      [employeeId, dto.kind, dto.dateFrom, dto.dateTo, dto.reason || null, TIME_KINDS.includes(dto.kind) ? dto.timeAt : null],
    );
    void this.announceRequest(employeeId, dto);
    return { id: row.id };
  }

  /** So'rov haqida HR, superadmin va xodim filialining menejeriga xabar. */
  private async announceRequest(employeeId: number, dto: LeaveRequestDto) {
    const [emp] = await this.dataSource.query(
      `SELECT ${FULL_NAME} AS "fullName", e.filial_id AS "filialId", p.name AS "positionName" FROM employees e LEFT JOIN hr_positions p ON p.id = e.position_id WHERE e.id = $1`, [employeeId]);
    if (!emp) return;
    await this.notify.toStaff(leaveRequestText({ fullName: emp.fullName, positionName: emp.positionName, kind: dto.kind, dateFrom: dto.dateFrom, dateTo: dto.dateTo, reason: dto.reason, timeAt: dto.timeAt }), { filialId: emp.filialId, managers: true });
  }

  async listOwn(employeeId: number) {
    return this.dataSource.query(
      `SELECT id, kind, to_char(date_from, 'YYYY-MM-DD') AS "dateFrom", to_char(date_to, 'YYYY-MM-DD') AS "dateTo", reason, status,
              to_char(time_at, 'HH24:MI') AS "timeAt", manager_status AS "managerStatus", manager_note AS "managerNote",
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
              (l.date_to - l.date_from + 1) AS days, l.reason, l.status, l.decision_note AS "decisionNote", l.created_at AS "createdAt",
              to_char(l.time_at, 'HH24:MI') AS "timeAt", l.manager_status AS "managerStatus", l.manager_note AS "managerNote",
              mu.full_name AS "managerName", du.full_name AS "decidedByName"
         FROM hr_leave_requests l
         JOIN employees e ON e.id = l.employee_id
         LEFT JOIN users mu ON mu.id = l.manager_by
         LEFT JOIN users du ON du.id = l.decided_by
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

  /**
   * Ikki bosqich: menejer (filial rahbari) oldindan qaror beradi, yakuniy qaror HR yoki superadminda.
   * Menejer rad etsa so'rov yopiladi; tasdiqlasa HR'ga xabar boradi. HR rad etsa menejer tasdig'i bekor bo'ladi.
   */
  async decide(id: number, dto: LeaveDecisionDto, actor: { userId: number; role: string }, scope: FilialScope) {
    const userId = actor.userId;
    if (actor.role === 'manager' || actor.role === 'head_manager') return this.managerDecide(id, dto, userId, scope);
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

  private async managerDecide(id: number, dto: LeaveDecisionDto, userId: number, scope: FilialScope) {
    const rows = returnedRows(await this.dataSource.query(
      `UPDATE hr_leave_requests l SET manager_status = $2::text, manager_by = $3::int, manager_at = now(), manager_note = $4::text,
              status = CASE WHEN $2::text = 'rejected' THEN 'rejected' ELSE l.status END,
              decided_by = CASE WHEN $2::text = 'rejected' THEN $3::int ELSE l.decided_by END,
              decided_at = CASE WHEN $2::text = 'rejected' THEN now() ELSE l.decided_at END,
              decision_note = CASE WHEN $2::text = 'rejected' THEN $4::text ELSE l.decision_note END
         FROM employees e WHERE l.id = $1 AND e.id = l.employee_id AND ${this.scopeSql(scope, '$5')}
          AND l.status = 'pending' AND COALESCE(l.manager_status, 'pending') = 'pending'
       RETURNING l.id, l.employee_id AS "employeeId", l.kind, to_char(l.date_from, 'YYYY-MM-DD') AS "dateFrom", to_char(l.date_to, 'YYYY-MM-DD') AS "dateTo", e.filial_id AS "filialId"`,
      [id, dto.decision, userId, dto.note || null, scope.ids],
    ));
    if (!rows.length) throw new NotFoundException('So‘rov topilmadi yoki menejer qarori allaqachon berilgan');
    const leave = rows[0] as { employeeId: number; kind: string; dateFrom: string; dateTo: string; filialId: number | null };
    if (dto.decision === 'rejected') {
      void this.notify.toEmployees([leave.employeeId], leaveDecisionText({ kind: leave.kind, dateFrom: leave.dateFrom, dateTo: leave.dateTo, decision: 'rejected', note: dto.note }));
      return { id, status: 'rejected' };
    }
    const [info] = await this.dataSource.query(
      `SELECT ${FULL_NAME} AS "fullName", (SELECT full_name FROM users WHERE id = $2) AS "managerName" FROM employees e WHERE e.id = $1`, [leave.employeeId, userId]);
    if (info) void this.notify.toStaff(leaveManagerApprovedText({ fullName: info.fullName, kind: leave.kind, dateFrom: leave.dateFrom, managerName: info.managerName ?? 'Menejer' }), { filialId: null, managers: false });
    return { id, status: 'pending', managerStatus: 'approved' };
  }

  /** HR xodim nomidan ta'til yozadi: darhol tasdiqlangan. */
  async createByHr(dto: HrLeaveCreateDto, userId: number, scope: FilialScope, today: string) {
    const emp = await this.dataSource.query(`SELECT e.id FROM employees e WHERE e.id = $1 AND ${this.scopeSql(scope, '$2')}`, [dto.employeeId, scope.ids]);
    if (!emp.length) throw new NotFoundException('Xodim topilmadi');
    this.validateRange(dto, today, true);
    await this.assertNoOverlap(dto.employeeId, dto.dateFrom, dto.dateTo, dto.kind);
    const [row] = await this.dataSource.query(
      `INSERT INTO hr_leave_requests (employee_id, kind, date_from, date_to, reason, status, decided_by, decided_at, time_at)
       VALUES ($1, $2, $3, $4, $5, 'approved', $6, now(), $7) RETURNING id`,
      [dto.employeeId, dto.kind, dto.dateFrom, dto.dateTo, dto.reason || null, userId, TIME_KINDS.includes(dto.kind) ? dto.timeAt : null],
    );
    return { id: row.id };
  }

  // ---- Oylik hisob ----

  private async approvedLeaves(employeeId: number, month: string): Promise<LeaveSpan[]> {
    const rows = await this.dataSource.query(
      `SELECT to_char(date_from, 'YYYY-MM-DD') AS "from", to_char(date_to, 'YYYY-MM-DD') AS "to", kind
         FROM hr_leave_requests
        WHERE employee_id = $1 AND status = 'approved' AND kind NOT IN ('early_leave','late_arrival')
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
      `SELECT e.id, ${EMPLOYEE_SINCE_SQL} AS "hireDate", s.work_days AS "workDays"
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

  /** Davomat KPI pog'onalari (superadmin KPI sahifasida): label = foiz, amount = summa; dollarda bo'lsa kurs bo'yicha so'mga. */
  private async attendanceTiers(): Promise<{ percent: number; amount: number }[]> {
    const [rule] = await this.dataSource.query(
      `SELECT levels, currency, usd_rate::float8 AS rate FROM kpi_rules WHERE key = 'staff_attendance' AND active LIMIT 1`);
    if (!rule) return [];
    const rate = String(rule.currency).toUpperCase() === 'USD' ? Number(rule.rate) || 0 : 1;
    return ((rule.levels ?? []) as { label: string; amount: number }[])
      .map((l) => ({ percent: Number(String(l.label).replace(/[^0-9.]/g, '')), amount: Math.round(Number(l.amount) * rate) }))
      .filter((t) => Number.isFinite(t.percent) && t.percent > 0 && t.percent <= 100 && t.amount > 0);
  }

  /** Bitta xodim hisobini qayta hisoblaydi. Tasdiqlangan yoki to'langan bo'lsa false qaytaradi. */
  private async recalc(emp: EmployeeRow, month: string, today: string): Promise<boolean> {
    const exists = await this.dataSource.query(`SELECT id, status FROM hr_payroll WHERE employee_id = $1 AND month = $2`, [emp.id, month]);
    if (exists.length && exists[0].status !== 'draft') return false;
    const pay = await this.probation.resolveForEmployee(emp.id);
    const attendance = await this.dataSource.query(
      `SELECT to_char(work_date, 'YYYY-MM-DD') AS date, min(check_in_at) AS "checkInAt", max(late_min) AS "lateMin",
              sum(early_leave_min)::int AS "earlyMin", sum(break_late_min)::int AS "breakLateMin", sum(permit_min)::int AS "permitMin",
              bool_or(check_in_at IS NOT NULL AND check_out_at IS NULL AND work_date < $3::date) AS "noCheckout"
         FROM hr_attendance WHERE employee_id = $1 AND to_char(work_date, 'YYYY-MM') = $2 AND review_status <> 'rejected'
         GROUP BY work_date`,
      [emp.id, month, today],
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
              course_exam_penalty::float8 AS "coursePenalty", late_big_after_min AS "bigAfter", late_big_penalty::float8 AS "bigPenalty",
              early_penalty_per_min::float8 AS "earlyPerMin", break_penalty_per_min::float8 AS "breakPerMin", no_checkout_penalty::float8 AS "noCheckout",
              permit_penalty_per_min::float8 AS "permitPerMin", permit_day_penalty::float8 AS "permitPerDay",
              lesson_late_per_min::float8 AS "lessonPerMin", lesson_outside_penalty::float8 AS "lessonOutside",
              weekly_review_penalty::float8 AS "weeklyReview", task_overdue_penalty::float8 AS "taskOverdue"
         FROM hr_pay_settings WHERE scope = 'global' LIMIT 1`);
    const cfg = (fineCfg ?? {}) as Record<string, number | null>;
    const waived = (await this.dataSource.query(
      `SELECT kind FROM hr_fines WHERE employee_id = $1 AND month = $2 AND cancelled_at IS NOT NULL`, [emp.id, month],
    )).map((r: { kind: FineKind }) => r.kind);
    // Past natija: ma'muriyat o'tkazgan fan imtihoni (uyda ishlangan mashq emas, baholangan) varaqdagi o'tish foizidan past.
    // O'tish foizini savol tuzuvchi varaqda qo'yadi; foiz qo'yilmagan varaq uchun jarima yo'q.
    const [fails] = await this.dataSource.query(
      `SELECT (SELECT count(*) FROM hr_exam_attempts WHERE employee_id = $1 AND NOT practice AND NOT needs_grading AND max_score > 0
                 AND pass_percent IS NOT NULL AND to_char(submitted_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM') = $2
                 AND score * 100.0 / max_score < pass_percent)
            + (SELECT count(*) FROM hr_tests WHERE employee_id = $1 AND status = 'done' AND percent IS NOT NULL AND kind <> 'guide'
                 AND pass_percent IS NOT NULL AND to_char(finished_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM') = $2
                 AND percent < pass_percent) AS n`,
      [emp.id, month],
    );
    // Belgilangan vaqtda imtihonga kirmagan (seans tugagan oy bo'yicha): past natija kabi jarima.
    const [missed] = await this.dataSource.query(
      `SELECT count(*)::int AS n FROM hr_exam_assignments a JOIN hr_exam_sessions s ON s.id = a.session_id
        WHERE a.employee_id = $1 AND (a.status = 'missed' OR (a.status = 'pending' AND s.ends_at < now()))
          AND to_char(s.ends_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM') = $2`, [emp.id, month]);
    // Yo'riqnoma bo'yicha imtihon (HR belgilagan, onlayn yoki markazda): o'tolmagan yoki kirmagan har biri.
    // Yo'riqnomaning o'zi (darslar va mashq) jarimasiz.
    const [courseFails] = await this.dataSource.query(
      `SELECT count(*)::int AS n FROM hr_guide_exam_assignments a JOIN hr_guide_exams x ON x.id = a.exam_id
         LEFT JOIN hr_tests t ON t.id = a.test_id
        WHERE a.employee_id = $1 AND x.cancelled_at IS NULL
          AND ((a.status = 'missed' OR (a.status = 'pending' AND x.ends_at < now())) AND to_char(x.ends_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM') = $2
               OR a.status = 'done' AND t.passed = false AND to_char(t.finished_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM') = $2)`, [emp.id, month]);
    // O'qituvchi darslari (xodim hisobi user_id orqali): kech boshlangan daqiqalar va hududdan tashqarida tugatilganlar.
    const [lessons] = await this.dataSource.query(
      `SELECT COALESCE(sum(l.late_min), 0)::int AS "lateMin", count(*) FILTER (WHERE l.end_outside)::int AS outside
         FROM teacher_lessons l JOIN employees e ON e.user_id = l.teacher_user_id
        WHERE e.id = $1 AND to_char(l.lesson_date, 'YYYY-MM') = $2`,
      [emp.id, month],
    );
    // Haftalik so'rovnoma: shu oyda tugagan (yakshanbasi shu oyda) va imtiyozi (seshanbagacha) o'tgan haftalarda
    // to'ldirilmagan (o'quvchi × hafta). Xodim shu haftada tasdiqlangan ta'tilda bo'lsa hisoblanmaydi.
    const [weekly] = await this.dataSource.query(
      `SELECT count(*)::int AS n FROM weekly_reviews w JOIN employees e ON e.user_id = w.reviewer_user_id
        WHERE e.id = $1 AND w.submitted_at IS NULL AND to_char(w.week_start + 6, 'YYYY-MM') = $2
          AND w.week_start + 9 <= (now() AT TIME ZONE 'Asia/Tashkent')::date
          AND NOT EXISTS (SELECT 1 FROM hr_leave_requests lr WHERE lr.employee_id = e.id AND lr.status = 'approved'
                            AND lr.kind NOT IN ('early_leave', 'late_arrival')
                            AND lr.date_from <= w.week_start + 6 AND lr.date_to >= w.week_start)`,
      [emp.id, month],
    );
    // Vazifalar: muddati shu oyda bo'lib, o'tib ketgan va muddatgacha (oxirgi qadam muddat kunida yoki oldin) tugatilmaganlar.
    const [tasks] = await this.dataSource.query(
      `SELECT count(*)::int AS n FROM tasks t JOIN employees e ON e.user_id = t.assignee_id
        WHERE e.id = $1 AND t.due_date IS NOT NULL AND to_char(t.due_date, 'YYYY-MM') = $2
          AND t.due_date < (now() AT TIME ZONE 'Asia/Tashkent')::date
          AND EXISTS (SELECT 1 FROM task_steps s WHERE s.task_id = t.id)
          AND (EXISTS (SELECT 1 FROM task_steps s WHERE s.task_id = t.id AND s.completed_at IS NULL)
               OR (SELECT max(s.completed_at) FROM task_steps s WHERE s.task_id = t.id) AT TIME ZONE 'Asia/Tashkent' >= t.due_date + 1)`,
      [emp.id, month],
    );
    const result = computePayroll({
      // Oy o'rtasida boshlagan (birinchi sinov kuni yoki ishga qabul): oylik qolgan ish kunlariga bo'linadi, sinov kunlari puli ayriladi.
      month, today, base, workDays: emp.workDays, since: emp.hireDate,
      presentDates: attendance.filter((a: { checkInAt: string | null }) => a.checkInAt).map((a: { date: string }) => a.date),
      lateMinutes: attendance.reduce((sum: number, a: { lateMin: number }) => sum + (a.lateMin || 0), 0),
      // Bepul daqiqa yo'q: kechikishning har daqiqasi hisoblanadi.
      latePenaltyPerMin: cfg.perMin ?? 0, lateFreeMin: 0,
      lateTimes: attendance.filter((a: { lateMin: number }) => (a.lateMin || 0) > 0).length, latePenaltyPerTime: cfg.perTime ?? 0,
      lateDayMinutes: attendance.map((a: { lateMin: number }) => a.lateMin || 0).filter((m: number) => m > 0),
      lateBigAfterMin: cfg.bigAfter ?? null, lateBigPenalty: cfg.bigPenalty ?? 0,
      leaveFreeDays: cfg.leaveFree ?? null, leavePenaltyPerDay: cfg.leavePerDay ?? 0,
      examFails: Number(fails?.n ?? 0) + Number(missed?.n ?? 0), examPenalty: cfg.examPenalty ?? 0, absentPenaltyPerDay: cfg.absentPerDay ?? 0, waived,
      courseFails: Number(courseFails?.n ?? 0), coursePenalty: cfg.coursePenalty ?? 0,
      earlyMinutes: sumOf(attendance, 'earlyMin'), earlyPenaltyPerMin: cfg.earlyPerMin ?? 0,
      breakLateMinutes: sumOf(attendance, 'breakLateMin'), breakPenaltyPerMin: cfg.breakPerMin ?? 0,
      noCheckoutDays: attendance.filter((a: { noCheckout: boolean }) => a.noCheckout).length, noCheckoutPenalty: cfg.noCheckout ?? 0,
      permitMinutes: sumOf(attendance, 'permitMin'), permitPenaltyPerMin: cfg.permitPerMin ?? 0, permitPenaltyPerDay: cfg.permitPerDay ?? 0,
      lessonLateMinutes: Number(lessons?.lateMin ?? 0), lessonPenaltyPerMin: cfg.lessonPerMin ?? 0,
      lessonOutsideCount: Number(lessons?.outside ?? 0), lessonOutsidePenalty: cfg.lessonOutside ?? 0,
      weeklyReviewMissed: Number(weekly?.n ?? 0), weeklyReviewPenalty: cfg.weeklyReview ?? 0,
      taskOverdue: Number(tasks?.n ?? 0), taskOverduePenalty: cfg.taskOverdue ?? 0,
      attendanceTiers: await this.attendanceTiers(),
      leaves: await this.approvedLeaves(emp.id, month), probationDeduction: advance.total, adjustments,
    });
    await this.dataSource.query(
      `INSERT INTO hr_payroll (employee_id, month, base, planned_days, present_days, paid_leave_days, unpaid_leave_days, absent_days, late_min,
                               day_rate, absent_deduction, unpaid_deduction, late_deduction, probation_deduction, adjustments_total, net,
                               late_times, leave_extra_days, leave_fine, exam_fails, exam_fine, absent_fine, course_fails, course_fine,
                               early_min, early_fine, break_late_min, break_fine, no_checkout_days, no_checkout_fine,
                               permit_min, permit_days, permit_fine, attendance_pct, attendance_bonus, lesson_late_min, lesson_fine,
                               weekly_review_missed, weekly_review_fine, base_full, task_overdue, task_fine)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36,$37,$38,$39,$40,$41,$42)
       ON CONFLICT (employee_id, month) DO UPDATE SET base = EXCLUDED.base, planned_days = EXCLUDED.planned_days,
         present_days = EXCLUDED.present_days, paid_leave_days = EXCLUDED.paid_leave_days, unpaid_leave_days = EXCLUDED.unpaid_leave_days,
         absent_days = EXCLUDED.absent_days, late_min = EXCLUDED.late_min, day_rate = EXCLUDED.day_rate,
         absent_deduction = EXCLUDED.absent_deduction, unpaid_deduction = EXCLUDED.unpaid_deduction, late_deduction = EXCLUDED.late_deduction,
         probation_deduction = EXCLUDED.probation_deduction, adjustments_total = EXCLUDED.adjustments_total, net = EXCLUDED.net,
         late_times = EXCLUDED.late_times, leave_extra_days = EXCLUDED.leave_extra_days, leave_fine = EXCLUDED.leave_fine,
         exam_fails = EXCLUDED.exam_fails, exam_fine = EXCLUDED.exam_fine, absent_fine = EXCLUDED.absent_fine,
         course_fails = EXCLUDED.course_fails, course_fine = EXCLUDED.course_fine,
         early_min = EXCLUDED.early_min, early_fine = EXCLUDED.early_fine, break_late_min = EXCLUDED.break_late_min, break_fine = EXCLUDED.break_fine,
         no_checkout_days = EXCLUDED.no_checkout_days, no_checkout_fine = EXCLUDED.no_checkout_fine, permit_min = EXCLUDED.permit_min,
         permit_days = EXCLUDED.permit_days, permit_fine = EXCLUDED.permit_fine, attendance_pct = EXCLUDED.attendance_pct,
         attendance_bonus = EXCLUDED.attendance_bonus, lesson_late_min = EXCLUDED.lesson_late_min, lesson_fine = EXCLUDED.lesson_fine,
         weekly_review_missed = EXCLUDED.weekly_review_missed, weekly_review_fine = EXCLUDED.weekly_review_fine, base_full = EXCLUDED.base_full,
         task_overdue = EXCLUDED.task_overdue, task_fine = EXCLUDED.task_fine, updated_at = now()`,
      [emp.id, month, result.base, result.planned, result.present, result.paidLeave, result.unpaidLeave, result.absent,
        result.lateMin, result.dayRate, result.absentDeduction, result.unpaidDeduction, result.lateDeduction, result.probationDeduction, result.adjustmentsTotal, result.net,
        result.lateTimes, result.leaveExtraDays, result.leaveFine, result.examFails, result.examFine, result.absentFine, result.courseFails, result.courseFine,
        result.earlyMin, result.earlyFine, result.breakLateMin, result.breakFine, result.noCheckoutDays, result.noCheckoutFine,
        result.permitMin, result.permitDays, result.permitFine, result.attendancePct, result.attendanceBonus, result.lessonLateMin, result.lessonFine,
        result.weeklyReviewMissed, result.weeklyReviewFine, result.baseFull, result.taskOverdue, result.taskFine],
    );
    await this.saveFines(emp.id, month, result);
    return true;
  }

  /** Jarimalar tarixini yangilaydi: summa 0 bo'lgan va bekor qilinmagan yozuv olib tashlanadi, bekor qilingani saqlanadi. */
  private async saveFines(employeeId: number, month: string, result: PayrollResult) {
    const details: Record<FineKind, string> = {
      late: `${result.lateTimes} marta, jami ${result.lateMin} daqiqa kech qoldi`,
      leave: `${result.leaveExtraDays} kun ruxsat etilgandan ortiq ta'til`,
      exam: `${result.examFails} ta oylik fan imtihoni yoki test belgilangan natijadan past yoki imtihonga kirilmagan`,
      absent: `${result.absent} kun ruxsatsiz kelmadi`,
      course: `${result.courseFails} ta yo‘riqnoma imtihonidan ötolmadi yoki vaqtida topşirmadi`,
      early: `Ruxsatsiz ${result.earlyMin} daqiqa erta ketdi (tanaffus hisoblanmadi)`,
      break: `Tanaffusdan jami ${result.breakLateMin} daqiqa kech qaytdi`,
      no_checkout: `${result.noCheckoutDays} kun chiqiş belgilanmadi`,
      lesson: `Darslar jami ${result.lessonLateMin} daqiqa kech boşlandi, ${result.lessonOutside} ta dars hududdan taşqarida tugatildi`,
      permit: `Ruxsat bilan: ${result.permitMin} daqiqa va ${result.permitDays} kun`,
      weekly_review: `Haftalik sörovnoma: ${result.weeklyReviewMissed} ta öquvçi uçun töldirilmadi`,
      task: `${result.taskOverdue} ta vazifa muddatida bajarilmadi`,
    };
    const prevRows: { kind: FineKind; amount: number; waived: boolean }[] = await this.dataSource.query(
      `SELECT kind, amount::float8 AS amount, cancelled_at IS NOT NULL AS waived FROM hr_fines WHERE employee_id = $1 AND month = $2`, [employeeId, month]);
    const prev = Object.fromEntries(prevRows.filter((row) => !row.waived).map((row) => [row.kind, Number(row.amount)])) as Partial<Record<FineKind, number>>;
    const waived = prevRows.filter((row) => row.waived).map((row) => row.kind);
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
    await this.notifyFines(employeeId, month, fineIncreases(prev, result.fines, waived), details);
  }

  /** Joriy oyda jarima oshsa xodimga darhol xabar: kabinetda va HR botida. */
  private async notifyFines(employeeId: number, month: string, items: FineIncrease[], details: Partial<Record<FineKind, string>>) {
    if (!items.length) return;
    const [{ current }] = await this.dataSource.query(`SELECT to_char(now() AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM') AS current`);
    if (month !== current) return;
    const text = fineMessage(items, details);
    const [emp] = await this.dataSource.query(`SELECT user_id AS "userId" FROM employees WHERE id = $1`, [employeeId]);
    if (emp?.userId) {
      await this.dataSource.query(`INSERT INTO user_notifications (user_id, kind, title, body) VALUES ($1, 'fine', 'Jarima yozildi', $2)`, [emp.userId, text]);
    }
    await this.notify.toEmployees([employeeId], text).catch(() => undefined);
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
      `SELECT e.id, ${EMPLOYEE_SINCE_SQL} AS "hireDate", s.work_days AS "workDays"
         FROM employees e LEFT JOIN hr_shifts s ON s.id = e.shift_id AND s.is_active WHERE e.id = $1`, [employeeId]);
    if (emp) await this.recalc(emp as EmployeeRow, month, today);
  }

  async list(month: string, scope: FilialScope, filialId?: number) {
    if (filialId && !scope.ids.includes(filialId)) throw new NotFoundException('Filial topilmadi');
    const ids = filialId ? [filialId] : scope.ids;
    const items = await this.dataSource.query(
      `SELECT r.id, r.employee_id AS "employeeId", ${FULL_NAME} AS "fullName", f.name AS "filialName", p.name AS "positionName",
              r.base::float8 AS base, r.base_full::float8 AS "baseFull", r.planned_days AS "plannedDays", r.present_days AS "presentDays", r.paid_leave_days AS "paidLeaveDays",
              r.unpaid_leave_days AS "unpaidLeaveDays", r.absent_days AS "absentDays", r.late_min AS "lateMin", r.day_rate::float8 AS "dayRate",
              r.late_times AS "lateTimes", r.leave_extra_days AS "leaveExtraDays", r.leave_fine::float8 AS "leaveFine", r.exam_fails AS "examFails", r.exam_fine::float8 AS "examFine", r.course_fine::float8 AS "courseFine", r.course_fails AS "courseFails", r.early_min AS "earlyMin", r.early_fine::float8 AS "earlyFine",
              r.break_late_min AS "breakLateMin", r.break_fine::float8 AS "breakFine", r.no_checkout_days AS "noCheckoutDays", r.no_checkout_fine::float8 AS "noCheckoutFine",
              r.permit_min AS "permitMin", r.permit_days AS "permitDays", r.permit_fine::float8 AS "permitFine", r.attendance_pct::float8 AS "attendancePct", r.attendance_bonus::float8 AS "attendanceBonus", r.absent_fine::float8 AS "absentFine", r.absent_deduction::float8 AS "absentDeduction", r.unpaid_deduction::float8 AS "unpaidDeduction", r.late_deduction::float8 AS "lateDeduction",
              r.probation_deduction::float8 AS "probationDeduction", r.adjustments_total::float8 AS "adjustmentsTotal",
              r.net::float8 AS net, r.status, r.paid_at AS "paidAt"
         FROM hr_payroll r JOIN employees e ON e.id = r.employee_id
         LEFT JOIN filials f ON f.id = e.filial_id LEFT JOIN hr_positions p ON p.id = e.position_id
        WHERE r.month = $2 AND ${this.scopeSql(scope, '$1')} ORDER BY "fullName"`,
      [ids, month],
    );
    const sum = (key: string) => items.reduce((s: number, r: Record<string, number>) => s + (r[key] || 0), 0);
    return { month, items, totals: { base: sum('base'), net: sum('net'), bonus: sum('attendanceBonus'), deductions: sum('leaveFine') + sum('examFine') + sum('courseFine') + sum('absentFine') + sum('earlyFine') + sum('breakFine') + sum('noCheckoutFine') + sum('permitFine') + sum('absentDeduction') + sum('unpaidDeduction') + sum('lateDeduction') + sum('probationDeduction') } };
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
      `SELECT month, base::float8 AS base, base_full::float8 AS "baseFull", present_days AS "presentDays", planned_days AS "plannedDays", absent_days AS "absentDays",
              paid_leave_days AS "paidLeaveDays", unpaid_leave_days AS "unpaidLeaveDays", absent_deduction::float8 AS "absentDeduction",
              unpaid_deduction::float8 AS "unpaidDeduction", late_deduction::float8 AS "lateDeduction", late_min AS "lateMin",
              late_times AS "lateTimes", leave_extra_days AS "leaveExtraDays", leave_fine::float8 AS "leaveFine", exam_fails AS "examFails", exam_fine::float8 AS "examFine", course_fine::float8 AS "courseFine", course_fails AS "courseFails", absent_fine::float8 AS "absentFine",
              early_min AS "earlyMin", early_fine::float8 AS "earlyFine", break_late_min AS "breakLateMin", break_fine::float8 AS "breakFine",
              no_checkout_days AS "noCheckoutDays", no_checkout_fine::float8 AS "noCheckoutFine", permit_min AS "permitMin", permit_days AS "permitDays",
              permit_fine::float8 AS "permitFine", attendance_pct::float8 AS "attendancePct", attendance_bonus::float8 AS "attendanceBonus", probation_deduction::float8 AS "probationDeduction",
              adjustments_total::float8 AS "adjustmentsTotal", net::float8 AS net, status
         FROM hr_payroll WHERE employee_id = $1 AND status IN ('approved','paid') ORDER BY month DESC LIMIT 1`,
      [employeeId],
    );
    return row ?? null;
  }
}
