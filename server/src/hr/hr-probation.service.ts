import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import type { FilialScope } from '../filials/filial-scope.js';
import type { StartProbationDto, UpsertPaySettingsDto } from './dto/probation.dto.js';
import { probationProgress } from './hr-probation-logic.js';
import { canAccrue, canStartRound, netFirstMonth, resolvePay, type PayLayer, type ResolvedPay, PAY_FIELDS, SUPERADMIN_FIELDS, FINE_FIELDS, type PayField } from './hr-pay-logic.js';
import { returnedRows } from '../common/returned-rows.js';
import { examLevel } from './hr-exam-levels.js';
import { awardKpi } from '../kpi/kpi-rules.js';

/** Sinov testi rejasi: yo'riqnoma darsi (mavzu) va undan nechta savol. */
export type TestPlanItem = { lessonId: number; count: number };

/** Sozlama maydoni → hr_pay_settings ustuni (pul ustunlari float8 sifatida o'qiladi). */
const COLUMN: Record<PayField, string> = {
  monthlySalary: 'monthly_salary', probationDays: 'probation_days', probationDailyPay: 'probation_daily_pay',
  testQuestionCount: 'test_question_count', passPercent: 'pass_percent', maxRetries: 'max_retries',
  testIntervalDays: 'test_interval_days', latePenaltyPerMin: 'late_penalty_per_min', lateFreeMin: 'late_free_min',
  vacationDaysPerYear: 'vacation_days_per_year', latePenaltyPerTime: 'late_penalty_per_time',
  leaveFreeDaysPerMonth: 'leave_free_days_month', leavePenaltyPerDay: 'leave_penalty_per_day',
  examMinPercent: 'exam_min_percent', examPenalty: 'exam_penalty', absentPenaltyPerDay: 'absent_penalty_per_day', courseExamPenalty: 'course_exam_penalty', lateBigAfterMin: 'late_big_after_min', lateBigPenalty: 'late_big_penalty',
  earlyPenaltyPerMin: 'early_penalty_per_min', breakPenaltyPerMin: 'break_penalty_per_min', noCheckoutPenalty: 'no_checkout_penalty',
  permitPenaltyPerMin: 'permit_penalty_per_min', permitDayPenalty: 'permit_day_penalty',
  lessonLatePerMin: 'lesson_late_per_min', lessonOutsidePenalty: 'lesson_outside_penalty', weeklyReviewPenalty: 'weekly_review_penalty',
  taskOverduePenalty: 'task_overdue_penalty',
};
const NUMERIC = new Set<PayField>(['monthlySalary', 'probationDailyPay', 'latePenaltyPerMin', 'latePenaltyPerTime', 'leavePenaltyPerDay', 'examPenalty', 'absentPenaltyPerDay', 'lateBigPenalty', 'courseExamPenalty',
  'earlyPenaltyPerMin', 'breakPenaltyPerMin', 'noCheckoutPenalty', 'permitPenaltyPerMin', 'permitDayPenalty', 'lessonLatePerMin', 'lessonOutsidePenalty', 'weeklyReviewPenalty', 'taskOverduePenalty']);
const LAYER_COLUMNS = '\n  ' + PAY_FIELDS.map((f) => `${COLUMN[f]}${NUMERIC.has(f) ? '::float8' : ''} AS "${f}"`).join(', ');

type EmployeeRef = { id: number; status: string; position_id: number | null; hire_date: string | null };

/** Bir sinov davri cho'zishlar bilan birga ko'pi bilan shuncha kun. */
export const MAX_PROBATION_DAYS = 30;

@Injectable()
export class HrProbationService {
  constructor(private readonly dataSource: DataSource) {}

  private scopeSql(scope: FilialScope, param: string): string {
    return scope.all ? `(filial_id = ANY(${param}::int[]) OR filial_id IS NULL)` : `filial_id = ANY(${param}::int[])`;
  }

  // ---- Sozlamalar (3 qatlam) ----

  async listSettings() {
    const rows = await this.dataSource.query(`
      SELECT s.id, s.scope, s.ref_id AS "refId", ${LAYER_COLUMNS},
             CASE s.scope WHEN 'position' THEN p.name
                          WHEN 'employee' THEN trim(concat_ws(' ', e.last_name, e.first_name)) END AS "refName",
             CASE s.scope WHEN 'position' THEN d.name END AS "departmentName"
        FROM hr_pay_settings s
        LEFT JOIN hr_positions p ON s.scope = 'position' AND p.id = s.ref_id
        LEFT JOIN hr_departments d ON d.id = p.department_id
        LEFT JOIN employees e ON s.scope = 'employee' AND e.id = s.ref_id
       ORDER BY s.scope, "refName"`);
    return {
      global: rows.find((r: { scope: string }) => r.scope === 'global') ?? null,
      positions: rows.filter((r: { scope: string }) => r.scope === 'position'),
      employees: rows.filter((r: { scope: string }) => r.scope === 'employee'),
    };
  }

  /**
   * Bitta qatlamni saqlaydi. Yuborilmagan maydon (undefined) o'zgarmaydi, null bo'shatadi:
   * shunda Jarimalar va Sinov sozlamalari alohida sahifalardan bir-biriga tegmasdan saqlanadi.
   */
  async upsertSettings(dto: UpsertPaySettingsDto, userId: number, canSetPay = true) {
    const refId = dto.scope === 'global' ? null : dto.refId ?? null;
    if (dto.scope === 'position') await this.mustExist('hr_positions', refId, 'Lavozim topilmadi');
    if (dto.scope === 'employee') await this.mustExist('employees', refId, 'Xodim topilmadi');
    const [current] = await this.dataSource.query(
      `SELECT ${LAYER_COLUMNS} FROM hr_pay_settings WHERE scope = $1 AND COALESCE(ref_id, 0) = COALESCE($2::int, 0)`, [dto.scope, refId]);
    const input = { ...(dto as unknown as Record<PayField, number | null | undefined>) };
    // Jarima hammaga bitta: lavozim yoki xodim qatlamida jarima maydonlari saqlanmaydi.
    if (dto.scope !== 'global') for (const f of FINE_FIELDS) input[f] = null;
    const values = PAY_FIELDS.map((f) => {
      // HR pul va jarima maydonlarini o'zgartira olmaydi: mavjud qiymat saqlanadi.
      if (!canSetPay && SUPERADMIN_FIELDS.includes(f)) return (current?.[f] as number | null | undefined) ?? null;
      return input[f] === undefined ? ((current?.[f] as number | null | undefined) ?? null) : input[f] ?? null;
    });
    // Hamma maydon bo'sh bo'lsa, qatlam butunlay olib tashlanadi (umumiy qatlam bundan mustasno).
    if (dto.scope !== 'global' && values.every((v) => v === null)) {
      await this.dataSource.query(`DELETE FROM hr_pay_settings WHERE scope = $1 AND ref_id = $2`, [dto.scope, refId]);
      return { removed: true };
    }
    const cols = PAY_FIELDS.map((f) => COLUMN[f]);
    await this.dataSource.query(
      `INSERT INTO hr_pay_settings (scope, ref_id, ${cols.join(', ')}, updated_by, updated_at)
       VALUES ($1, $2, ${cols.map((_c, i) => `$${i + 3}`).join(', ')}, $${cols.length + 3}, now())
       ON CONFLICT (scope, COALESCE(ref_id, 0)) DO UPDATE SET
         ${cols.map((c) => `${c} = EXCLUDED.${c}`).join(', ')}, updated_by = EXCLUDED.updated_by, updated_at = now()`,
      [dto.scope, refId, ...values, userId],
    );
    return { removed: false };
  }

  private async mustExist(table: 'hr_positions' | 'employees', id: number | null, message: string) {
    if (!id) throw new BadRequestException(message);
    const rows = await this.dataSource.query(`SELECT 1 FROM ${table} WHERE id = $1`, [id]);
    if (!rows.length) throw new NotFoundException(message);
  }

  /** Xodim uchun samarali sozlamalar (testlar xizmati ham ishlatadi). */
  async resolveForEmployee(employeeId: number): Promise<ResolvedPay> {
    const rows = await this.dataSource.query(`SELECT id, status, position_id, NULL AS hire_date FROM employees WHERE id = $1`, [employeeId]);
    if (!rows.length) throw new NotFoundException('Xodim topilmadi');
    return this.resolveFor(rows[0] as EmployeeRef);
  }

  private async resolveFor(employee: EmployeeRef, manager?: EntityManager): Promise<ResolvedPay> {
    const run = (sql: string, params: unknown[]) => (manager ?? this.dataSource).query(sql, params);
    const rows: (PayLayer & { scope: string })[] = await run(
      `SELECT scope, ${LAYER_COLUMNS} FROM hr_pay_settings
        WHERE scope = 'global' OR (scope = 'employee' AND ref_id = $1) OR (scope = 'position' AND ref_id = $2)`,
      [employee.id, employee.position_id],
    );
    const pick = (scope: string) => rows.find((r) => r.scope === scope);
    // Xodim kartasidagi "Iş haqi" (oylik) xodim qatlamidagi oylik bölib hisoblanadi: alohida sozlama kiritilmagan bölsa shu ishlatiladi.
    const [card] = await run(`SELECT pay_type AS "payType", pay_amount::float8 AS amount FROM employees WHERE id = $1`, [employee.id]);
    const own = pick('employee');
    const cardSalary = card?.payType === 'monthly' && Number(card.amount) > 0 ? Number(card.amount) : null;
    const employeeLayer = own?.monthlySalary != null || cardSalary === null ? own : ({ ...(own ?? {}), monthlySalary: cardSalary } as PayLayer);
    return resolvePay({ global: pick('global'), position: pick('position'), employee: employeeLayer });
  }

  // ---- Xodim: sinov holati ----

  private async loadEmployee(id: number, scope: FilialScope): Promise<EmployeeRef> {
    const rows = await this.dataSource.query(
      `SELECT id, status, position_id, to_char(hire_date, 'YYYY-MM-DD') AS hire_date FROM employees
        WHERE id = $1 AND ${this.scopeSql(scope, '$2')}`,
      [id, scope.ids],
    );
    if (!rows.length) throw new NotFoundException('Xodim topilmadi');
    return rows[0] as EmployeeRef;
  }

  /** Karta uchun: samarali sozlamalar (manba bilan), sinov davrlari va to'lovlar. */
  async overview(employeeId: number, scope: FilialScope) {
    const employee = await this.loadEmployee(employeeId, scope);
    const [effective, rounds, payments] = await Promise.all([
      this.resolveFor(employee),
      this.dataSource.query(
        `SELECT id, round, to_char(start_date, 'YYYY-MM-DD') AS "startDate", days, daily_pay::float8 AS "dailyPay", status,
                ended_at AS "endedAt", note, test_plan AS "testPlan"
           FROM hr_probations WHERE employee_id = $1 ORDER BY round`, [employeeId]),
      this.dataSource.query(
        `SELECT id, probation_id AS "probationId", to_char(work_date, 'YYYY-MM-DD') AS "workDate", amount::float8 AS amount,
                paid_at AS "paidAt", to_char(deducted_month, 'YYYY-MM') AS "deductedMonth"
           FROM hr_probation_payments WHERE employee_id = $1 ORDER BY work_date`, [employeeId]),
    ]);
    const tests = await this.dataSource.query(
      `SELECT id, kind, percent, level, passed, correct_count AS "correct", total, finished_at AS "finishedAt"
         FROM hr_tests WHERE employee_id = $1 AND status = 'done' ORDER BY finished_at DESC LIMIT 5`, [employeeId]);
    /** Fan va til imtihonlari: sinovdagi xodimning rasmiy (mashq emas) natijalari va hali topşirilmagan tayinlashlar. */
    const examRows: Array<{ id: number; title: string; subject: string; score: number | null; maxScore: number | null; needsGrading: boolean; submittedAt: string }> = await this.dataSource.query(
      `SELECT id, title, subject, score::float8 AS score, max_score::float8 AS "maxScore", needs_grading AS "needsGrading", submitted_at AS "submittedAt"
         FROM hr_exam_attempts WHERE employee_id = $1 AND status = 'submitted' AND practice = false ORDER BY submitted_at DESC LIMIT 5`, [employeeId]);
    const exams = examRows.map((row) => ({
      ...row,
      level: !row.needsGrading && row.score !== null && row.maxScore !== null ? examLevel(row.subject, row.score, row.maxScore) : null,
    }));
    const [{ count: pendingExams }] = await this.dataSource.query(
      `SELECT count(*)::int AS count FROM hr_exam_assignments WHERE employee_id = $1 AND status IN ('pending', 'started')`, [employeeId]);
    const total = payments.reduce((sum: number, p: { amount: number }) => sum + p.amount, 0);
    const pending = payments
      .filter((p: { deductedMonth: string | null }) => !p.deductedMonth)
      .reduce((sum: number, p: { amount: number }) => sum + p.amount, 0);
    const monthly = effective.monthlySalary.value ?? 0;
    const active = (rounds as Array<{ id: number; days: number; dailyPay: number; status: string; testPlan: TestPlanItem[] | null }>).find((r) => r.status === 'active');
    const progress = active ? probationProgress({
      days: active.days, dailyPay: active.dailyPay,
      paidDays: payments.filter((p: { probationId: number }) => p.probationId === active.id).length,
    }) : null;
    return {
      status: employee.status,
      progress,
      topics: await this.topics(),
      effective,
      rounds,
      payments,
      tests,
      exams,
      pendingExams: pendingExams as number,
      totals: { earned: total, toDeduct: pending, firstMonth: netFirstMonth({ monthly, advance: pending }) },
    };
  }

  async start(employeeId: number, dto: StartProbationDto, userId: number, scope: FilialScope, today: string) {
    const employee = await this.loadEmployee(employeeId, scope);
    if (employee.status === 'dismissed' || employee.status === 'leave') {
      throw new BadRequestException('Ishdan bo‘shatilgan yoki ta‘tildagi xodim uchun sinov boşlanmaydi');
    }
    return this.dataSource.transaction(async (m) => {
      const active = await m.query(`SELECT 1 FROM hr_probations WHERE employee_id = $1 AND status = 'active'`, [employeeId]);
      if (active.length) throw new ConflictException('Sinov davri allaqachon davom etmoqda');
      if (employee.status === 'active') {
        const hired = await m.query(`SELECT 1 FROM hr_probations WHERE employee_id = $1 AND status = 'hired'`, [employeeId]);
        if (hired.length) throw new BadRequestException('Xodim ishga olingan, qayta sinov boşlab bölmaydi');
      }
      const effective = await this.resolveFor(employee, m);
      const rounds = Number((await m.query(`SELECT count(*)::int AS n FROM hr_probations WHERE employee_id = $1`, [employeeId]))[0].n);
      if (!canStartRound({ rounds, maxRetries: effective.maxRetries.value ?? 0 })) {
        throw new BadRequestException('Qayta urinişlar limiti tugagan, qarorni HR qabul qiladi');
      }
      const days = dto.days ?? effective.probationDays.value;
      const dailyPay = dto.dailyPay ?? effective.probationDailyPay.value;
      if (!days || dailyPay === null || dailyPay === undefined) {
        throw new BadRequestException('Sinov kunlari va kunlik summa sozlanmagan (HR → Sozlamalar)');
      }
      const created = await m.query(
        // Yangi urinishga oldingi davrning test rejasi ko'chadi (HR qaytadan tuzmasin).
        `INSERT INTO hr_probations (employee_id, round, start_date, days, daily_pay, created_by, test_plan)
         VALUES ($1, $2, $3, $4, $5, $6,
                 (SELECT p.test_plan FROM hr_probations p WHERE p.employee_id = $1 AND p.test_plan IS NOT NULL ORDER BY p.round DESC LIMIT 1))
         RETURNING id, round`,
        [employeeId, rounds + 1, today, days, dailyPay, userId],
      );
      await m.query(`UPDATE employees SET status = 'probation', updated_at = now() WHERE id = $1`, [employeeId]);
      return { id: created[0].id as number, round: created[0].round as number, days, dailyPay };
    });
  }

  private async activeRound(employeeId: number, manager: EntityManager) {
    const rows = await manager.query(`SELECT id FROM hr_probations WHERE employee_id = $1 AND status = 'active' FOR UPDATE`, [employeeId]);
    if (!rows.length) throw new BadRequestException('Faol sinov davri yo‘q');
    return rows[0].id as number;
  }

  /** Test o'tilmadi yoki HR "yaramadi" dedi: davr yopiladi, xodim sinovda qoladi (ketadi yoki qayta urinadi). */
  async fail(employeeId: number, reason: string | undefined, scope: FilialScope) {
    await this.loadEmployee(employeeId, scope);
    return this.dataSource.transaction(async (m) => {
      const id = await this.activeRound(employeeId, m);
      await m.query(`UPDATE hr_probations SET status = 'failed', ended_at = now(), note = $2 WHERE id = $1`, [id, reason ?? null]);
      return { id, status: 'failed' };
    });
  }

  /** Sinov testi mavzulari: hamma bo'limlarning nashr qilingan qabul varaqlari va faol savollari soni. */
  /** Sinov testi mavzulari: nashr qilingan yo'riqnomalarning testli darslari (alohida sinov testi kiritilmaydi). */
  async topics(): Promise<Array<{ lessonId: number; title: string; guideId: number; guideTitle: string; available: number }>> {
    return this.dataSource.query(
      `SELECT l.id AS "lessonId", l.title, g.id AS "guideId", g.title AS "guideTitle",
              jsonb_array_length(coalesce(l.quiz, '[]'::jsonb))::int AS available
         FROM hr_guide_lessons l JOIN hr_guides g ON g.id = l.guide_id
        WHERE g.is_published AND jsonb_array_length(coalesce(l.quiz, '[]'::jsonb)) > 0
        ORDER BY g.sort, g.title, l.sort, l.id`);
  }

  /** HR sinov testini mavzulardan tuzadi: har mavzudan nechta savol (bordan ko'p emas). Bo'sh ro'yxat — rejani olib tashlash. */
  async setTestPlan(employeeId: number, items: TestPlanItem[], scope: FilialScope) {
    await this.loadEmployee(employeeId, scope);
    const available = new Map((await this.topics()).map((t) => [t.lessonId, t]));
    const seen = new Set<number>();
    const plan: TestPlanItem[] = [];
    for (const item of items) {
      if (seen.has(item.lessonId)) throw new BadRequestException('Bir mavzu ikki marta tanlangan');
      seen.add(item.lessonId);
      const topic = available.get(item.lessonId);
      if (!topic) throw new BadRequestException('Mavzu topilmadi: yo‘riqnoma nashr qilinmagan yoki darsda test yöq');
      if (item.count > topic.available) throw new BadRequestException(`«${topic.title}» da faqat ${topic.available} ta savol bor`);
      if (item.count > 0) plan.push({ lessonId: item.lessonId, count: item.count });
    }
    return this.dataSource.transaction(async (m) => {
      const id = await this.activeRound(employeeId, m);
      await m.query(`UPDATE hr_probations SET test_plan = $2::jsonb WHERE id = $1`, [id, plan.length ? JSON.stringify(plan) : null]);
      return { id, testPlan: plan, total: plan.reduce((s, p) => s + p.count, 0) };
    });
  }

  /** Sinov muddatini cho'zish (1–7 kun): xodim "Sinov tugaganlar" dan yana "Sinovdagilar" ga qaytadi. */
  async extend(employeeId: number, days: number, userId: number, scope: FilialScope) {
    await this.loadEmployee(employeeId, scope);
    if (!Number.isInteger(days) || days < 1 || days > 7) throw new BadRequestException('Muddatni 1 kundan 7 kungacha çöziş mumkin');
    return this.dataSource.transaction(async (m) => {
      const id = await this.activeRound(employeeId, m);
      const [row] = returnedRows<{ days: number }>(await m.query(
        `UPDATE hr_probations SET days = days + $2,
                -- Izoh 300 belgidan oshmasin: eng oxirgi yozuvlar qoladi.
                note = right(concat_ws(E'\n', note, to_char(now() AT TIME ZONE 'Asia/Tashkent', 'DD.MM.YYYY') || ': muddat ' || $2 || ' kunga çözildi (' || (SELECT full_name FROM users WHERE id = $3) || ')'), 300)
          WHERE id = $1 AND days + $2 <= $4 RETURNING days`, [id, days, userId, MAX_PROBATION_DAYS]));
      if (!row) throw new BadRequestException(`Sinov muddati jami ${MAX_PROBATION_DAYS} kundan oşmaydi.`);
      return { id, days: row.days as number };
    });
  }

  /** Ishga qabul: xodim faol bo'ladi, oylik samarali sozlamadan olinadi. */
  async hire(employeeId: number, scope: FilialScope, today: string, actorId?: number) {
    const employee = await this.loadEmployee(employeeId, scope);
    return this.dataSource.transaction(async (m) => {
      const id = await this.activeRound(employeeId, m);
      const effective = await this.resolveFor(employee, m);
      const monthly = effective.monthlySalary.value;
      await m.query(`UPDATE hr_probations SET status = 'hired', ended_at = now(), decided_by = $2 WHERE id = $1`, [id, actorId ?? null]);
      // HR KPI: shu sinov davrida yakuniy testdan o'tib ishga olindi (qoida faqat HR roliga yozadi).
      if (actorId) {
        const [passed] = await m.query(`SELECT 1 FROM hr_tests WHERE probation_id = $1 AND kind = 'probation' AND status = 'done' AND passed LIMIT 1`, [id]);
        if (passed) await awardKpi(m, { userId: actorId, ruleKey: 'hr_hire_tested', refType: 'employee', refId: employeeId, label: `Xodim #${employeeId}: test bilan ishga qabul` });
      }
      await m.query(
        `UPDATE employees SET status = 'active', hire_date = COALESCE(hire_date, $2),
                pay_type = CASE WHEN $3::numeric IS NULL THEN pay_type ELSE 'monthly' END,
                pay_amount = COALESCE($3::numeric, pay_amount), updated_at = now()
          WHERE id = $1`,
        [employeeId, today, monthly],
      );
      return { id, status: 'hired', monthlySalary: monthly };
    });
  }

  /** Xodim ketdi: olgan kunlik pullari o'zida qoladi (ushlab qolinmaydi), karta yopiladi. */
  async leave(employeeId: number, reason: string | undefined, scope: FilialScope, today: string) {
    await this.loadEmployee(employeeId, scope);
    return this.dataSource.transaction(async (m) => {
      await m.query(
        `UPDATE hr_probations SET status = 'left', ended_at = now(), note = COALESCE($2, note)
          WHERE employee_id = $1 AND status = 'active'`,
        [employeeId, reason ?? null],
      );
      await m.query(
        `UPDATE employees SET status = 'dismissed', dismissed_at = $2, dismissed_reason = $3, updated_at = now() WHERE id = $1`,
        [employeeId, today, reason ?? 'Sinovdan keyin ketdi'],
      );
      return { status: 'dismissed' };
    });
  }

  async markPaid(paymentId: number, paid: boolean, userId: number, scope: FilialScope) {
    const rows = returnedRows(await this.dataSource.query(
      `UPDATE hr_probation_payments pay
          SET paid_at = CASE WHEN $2 THEN now() ELSE NULL END, paid_by = CASE WHEN $2 THEN $3::int ELSE NULL END
         FROM employees e
        WHERE pay.id = $1 AND e.id = pay.employee_id AND ${this.scopeSql(scope, '$4').replace(/filial_id/g, 'e.filial_id')}
          AND pay.deducted_month IS NULL
        RETURNING pay.id`,
      [paymentId, paid, userId, scope.ids],
    ));
    if (!rows.length) throw new NotFoundException('To‘lov topilmadi yoki oylikdan allaqachon ushlab qolingan');
    return { id: paymentId, paid };
  }

  /** Xodimning o'z ko'rinishi (Mini App) uchun: faol sinov davri bo'lsa qisqa xulosa. */
  async mini(employeeId: number) {
    const rows = await this.dataSource.query(
      `SELECT p.round, p.days, p.daily_pay::float8 AS "dailyPay", to_char(p.start_date, 'YYYY-MM-DD') AS "startDate",
              count(x.id)::int AS "paidDays", COALESCE(sum(x.amount), 0)::float8 AS earned
         FROM hr_probations p LEFT JOIN hr_probation_payments x ON x.probation_id = p.id
        WHERE p.employee_id = $1 AND p.status = 'active'
        GROUP BY p.id`,
      [employeeId],
    );
    return rows[0] ?? null;
  }

  // ---- Davomatdan avtomatik yozuv ----

  /** Kirish belgilanganda: sinovdagi xodimga shu kun uchun kunlik pul yoziladi (bir kunga bir marta). */
  async accrueForCheckIn(employeeId: number, workDate: string): Promise<void> {
    await this.dataSource.transaction(async (m) => {
      const rounds = await m.query(
        `SELECT p.id, p.days, p.daily_pay, (SELECT count(*)::int FROM hr_probation_payments x WHERE x.probation_id = p.id) AS paid_days
           FROM hr_probations p JOIN employees e ON e.id = p.employee_id
          WHERE p.employee_id = $1 AND p.status = 'active' AND e.status = 'probation' AND p.start_date <= $2::date
          FOR UPDATE OF p`,
        [employeeId, workDate],
      );
      if (!rounds.length) return;
      const r = rounds[0];
      if (!canAccrue({ active: true, paidDays: r.paid_days, days: r.days })) return;
      await m.query(
        `INSERT INTO hr_probation_payments (probation_id, employee_id, work_date, amount)
         VALUES ($1, $2, $3, $4) ON CONFLICT (probation_id, work_date) DO NOTHING`,
        [r.id, employeeId, workDate, r.daily_pay],
      );
    });
  }

  /** Menejer kirishni rad etsa, hali to'lanmagan kunlik pul bekor qilinadi; qayta tasdiqlansa yana yoziladi. */
  async syncReview(attendanceId: number, status: 'ok' | 'rejected'): Promise<void> {
    const rows = await this.dataSource.query(
      `SELECT employee_id AS "employeeId", to_char(work_date, 'YYYY-MM-DD') AS "workDate" FROM hr_attendance WHERE id = $1`,
      [attendanceId],
    );
    if (!rows.length) return;
    const { employeeId, workDate } = rows[0] as { employeeId: number; workDate: string };
    if (status === 'rejected') {
      await this.dataSource.query(
        `DELETE FROM hr_probation_payments WHERE employee_id = $1 AND work_date = $2 AND paid_at IS NULL AND deducted_month IS NULL`,
        [employeeId, workDate],
      );
    } else {
      await this.accrueForCheckIn(employeeId, workDate);
    }
  }
}
