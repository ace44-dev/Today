import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { UpsertQuestionDto } from './dto/test.dto.js';
import { tashkentClock } from './hr-attendance-logic.js';
import { HrProbationService } from './hr-probation.service.js';
import { buildItems, computeLevel, gradeTest, isPeriodicDue, pickQuestions, type BankQuestion, type TestItem } from './hr-test-logic.js';
import { returnedRows } from '../common/returned-rows.js';

type Kind = 'probation' | 'periodic';
/** Mijozga javobsiz yuboriladigan savol (to'g'ri javob serverda qoladi). */
const publicItems = (items: TestItem[]) => items.map(({ text, options, level }) => ({ text, options, level }));

@Injectable()
export class HrTestsService {
  constructor(private readonly dataSource: DataSource, private readonly probation: HrProbationService) {}

  // ---- Savollar banki (HR) ----

  async listQuestions(filter: { departmentId?: number; level?: string; includeInactive?: boolean }) {
    const where: string[] = []; const params: unknown[] = [];
    if (filter.departmentId) { params.push(filter.departmentId); where.push(`q.department_id = $${params.length}`); }
    if (filter.level) { params.push(filter.level); where.push(`q.level = $${params.length}`); }
    if (!filter.includeInactive) where.push('q.is_active');
    return this.dataSource.query(
      `SELECT q.id, q.department_id AS "departmentId", d.name AS "departmentName", q.level, q.text, q.options, q.correct, q.is_active AS "isActive"
         FROM hr_test_questions q JOIN hr_departments d ON d.id = q.department_id
        ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
        ORDER BY d.name, q.level NULLS FIRST, q.id DESC LIMIT 500`,
      params,
    );
  }

  /** Bo'lim va daraja bo'yicha savollar soni (bank to'liqligini ko'rish uchun). */
  async summary() {
    return this.dataSource.query(
      `SELECT d.id AS "departmentId", d.name AS "departmentName", q.level, count(q.id)::int AS count
         FROM hr_departments d LEFT JOIN hr_test_questions q ON q.department_id = d.id AND q.is_active
        GROUP BY d.id, d.name, q.level ORDER BY d.name, q.level NULLS FIRST`,
    );
  }

  private checkQuestion(dto: UpsertQuestionDto) {
    if (dto.correct >= dto.options.length) throw new BadRequestException('To‘g‘ri javob variantlar oralig‘ida bölişi kerak');
    if (new Set(dto.options.map((o) => o.toLowerCase())).size !== dto.options.length) throw new BadRequestException('Variantlar bir-biridan farq qilişi kerak');
  }

  async createQuestion(dto: UpsertQuestionDto, userId: number) {
    this.checkQuestion(dto);
    const dep = await this.dataSource.query(`SELECT 1 FROM hr_departments WHERE id = $1`, [dto.departmentId]);
    if (!dep.length) throw new NotFoundException('Bölim topilmadi');
    const rows = await this.dataSource.query(
      `INSERT INTO hr_test_questions (department_id, level, text, options, correct, created_by) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [dto.departmentId, dto.level ?? null, dto.text, JSON.stringify(dto.options), dto.correct, userId],
    );
    return { id: rows[0].id as number };
  }

  async updateQuestion(id: number, dto: UpsertQuestionDto) {
    this.checkQuestion(dto);
    const rows = returnedRows(await this.dataSource.query(
      `UPDATE hr_test_questions SET department_id = $2, level = $3, text = $4, options = $5, correct = $6,
              is_active = COALESCE($7, is_active), updated_at = now() WHERE id = $1 RETURNING id`,
      [id, dto.departmentId, dto.level ?? null, dto.text, JSON.stringify(dto.options), dto.correct, dto.isActive ?? null],
    ));
    if (!rows.length) throw new NotFoundException('Savol topilmadi');
    return { id };
  }

  /** O'chirmaymiz: eski testlar natijalari saqlanadi, savol faqat bankdan chiqariladi. */
  async deactivateQuestion(id: number) {
    const rows = returnedRows(await this.dataSource.query(`UPDATE hr_test_questions SET is_active = false, updated_at = now() WHERE id = $1 RETURNING id`, [id]));
    if (!rows.length) throw new NotFoundException('Savol topilmadi');
    return { id };
  }

  async results(filter: { employeeId?: number; limit?: number }) {
    const params: unknown[] = []; let where = `t.status = 'done'`;
    if (filter.employeeId) { params.push(filter.employeeId); where += ` AND t.employee_id = $${params.length}`; }
    params.push(Math.min(filter.limit ?? 100, 300));
    return this.dataSource.query(
      `SELECT t.id, t.employee_id AS "employeeId", trim(concat_ws(' ', e.last_name, e.first_name)) AS "employeeName",
              d.name AS "departmentName", t.kind, t.percent, t.level, t.passed, t.correct_count AS correct, t.total, t.finished_at AS "finishedAt"
         FROM hr_tests t JOIN employees e ON e.id = t.employee_id LEFT JOIN hr_departments d ON d.id = e.department_id
        WHERE ${where} ORDER BY t.finished_at DESC LIMIT $${params.length}`,
      params,
    );
  }

  // ---- Xodim (Mini App) ----

  private async employeeRow(employeeId: number) {
    const rows = await this.dataSource.query(
      `SELECT id, status, department_id AS "departmentId", to_char(hire_date, 'YYYY-MM-DD') AS "hireDate" FROM employees WHERE id = $1`, [employeeId]);
    if (!rows.length || rows[0].status === 'dismissed') throw new NotFoundException('Xodim topilmadi');
    return rows[0] as { id: number; status: string; departmentId: number | null; hireDate: string | null };
  }

  /** Xodimga hozir qaysi test ochiq: yakuniy (sinov kunlari tugagan) yoki davriy (vaqti kelgan). */
  async due(employeeId: number, now = new Date()) {
    const emp = await this.employeeRow(employeeId);
    const pay = await this.probation.resolveForEmployee(employeeId);
    const bank = emp.departmentId
      ? Number((await this.dataSource.query(`SELECT count(*)::int AS n FROM hr_test_questions WHERE department_id = $1 AND is_active`, [emp.departmentId]))[0].n)
      : 0;
    const [active] = await this.dataSource.query(`SELECT id, kind FROM hr_tests WHERE employee_id = $1 AND status = 'active'`, [employeeId]);
    const [last] = await this.dataSource.query(
      `SELECT kind, percent, level, passed, to_char(finished_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM-DD') AS "date"
         FROM hr_tests WHERE employee_id = $1 AND status = 'done' ORDER BY finished_at DESC LIMIT 1`, [employeeId]);
    const [round] = await this.dataSource.query(
      `SELECT p.days, (SELECT count(*)::int FROM hr_probation_payments x WHERE x.probation_id = p.id) AS paid
         FROM hr_probations p WHERE p.employee_id = $1 AND p.status = 'active'`, [employeeId]);
    const [doneFinal] = round
      ? await this.dataSource.query(
        `SELECT 1 FROM hr_tests t JOIN hr_probations p ON p.id = t.probation_id WHERE t.employee_id = $1 AND p.status = 'active' AND t.status = 'done' AND t.passed`, [employeeId])
      : [];
    const probationFinal = !!round && emp.status === 'probation' && round.paid >= round.days && !doneFinal;
    const periodic = emp.status === 'active' && isPeriodicDue({
      intervalDays: pay.testIntervalDays.value, lastDoneDate: last?.date ?? null, hireDate: emp.hireDate, today: tashkentClock(now).date,
    });
    return {
      hasBank: bank > 0,
      probationFinal: probationFinal && bank > 0,
      periodic: periodic && bank > 0,
      inProgress: active ? { id: active.id as number, kind: active.kind as Kind } : null,
      last: last ?? null,
    };
  }

  async start(employeeId: number, kind: Kind) {
    const emp = await this.employeeRow(employeeId);
    const [existing] = await this.dataSource.query(`SELECT id, kind, items FROM hr_tests WHERE employee_id = $1 AND status = 'active'`, [employeeId]);
    if (existing) return { id: existing.id as number, kind: existing.kind as Kind, items: publicItems(existing.items as TestItem[]) };

    const state = await this.due(employeeId);
    if (!state.hasBank) throw new BadRequestException('Sizning bölim uçun test savollari hali kiritilmagan');
    if (kind === 'probation' ? !state.probationFinal : !state.periodic) throw new BadRequestException('Hozir bu test topşirilmaydi');

    const pay = await this.probation.resolveForEmployee(employeeId);
    const n = pay.testQuestionCount.value ?? 5;
    const passPercent = pay.passPercent.value ?? 80;
    const bank = (await this.dataSource.query(
      `SELECT id, level, text, options, correct FROM hr_test_questions WHERE department_id = $1 AND is_active`, [emp.departmentId],
    )) as BankQuestion[];
    // Xodim oxirgi 3 ta testda ko'rgan savollar keyingi testda kamroq uchraydi.
    const seenRows = await this.dataSource.query(
      `SELECT items FROM hr_tests WHERE employee_id = $1 ORDER BY started_at DESC LIMIT 3`, [employeeId]);
    const seen = new Set<number>(seenRows.flatMap((r: { items: TestItem[] }) => r.items.map((i) => i.qid)));
    const items = buildItems(pickQuestions(bank, n, seen));
    const [probation] = kind === 'probation' ? await this.dataSource.query(`SELECT id FROM hr_probations WHERE employee_id = $1 AND status = 'active'`, [employeeId]) : [];
    try {
      const rows = await this.dataSource.query(
        `INSERT INTO hr_tests (employee_id, kind, probation_id, items, total, pass_percent) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [employeeId, kind, probation?.id ?? null, JSON.stringify(items), items.length, passPercent],
      );
      return { id: rows[0].id as number, kind, items: publicItems(items) };
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') throw new ConflictException('Test allaqachon boşlangan');
      throw error;
    }
  }

  async finish(employeeId: number, testId: number, answers: (number | null)[]) {
    const [test] = await this.dataSource.query(
      `SELECT id, items, pass_percent AS "passPercent" FROM hr_tests WHERE id = $1 AND employee_id = $2 AND status = 'active'`, [testId, employeeId]);
    if (!test) throw new NotFoundException('Faol test topilmadi');
    const items = test.items as TestItem[];
    const clean = items.map((item, i) => {
      const a = answers[i];
      return Number.isInteger(a) && (a as number) >= 0 && (a as number) < item.options.length ? (a as number) : null;
    });
    const { correct, total, percent } = gradeTest(items, clean);
    const level = computeLevel(items, clean, test.passPercent);
    const passed = percent >= test.passPercent;
    await this.dataSource.query(
      `UPDATE hr_tests SET status = 'done', answers = $2, correct_count = $3, percent = $4, level = $5, passed = $6, finished_at = now() WHERE id = $1`,
      [testId, JSON.stringify(clean), correct, percent, level, passed],
    );
    return { id: testId, correct, total, percent, level, passed, passPercent: test.passPercent as number };
  }
}
