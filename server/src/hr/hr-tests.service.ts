import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { tashkentClock } from './hr-attendance-logic.js';
import { HrProbationService } from './hr-probation.service.js';
import { buildItems, computeLevel, gradeTest, isPeriodicDue, pickQuestions, type BankQuestion, type TestItem } from './hr-test-logic.js';

type Kind = 'probation' | 'periodic';
/** Mijozga javobsiz yuboriladigan savol (to'g'ri javob serverda qoladi). */
const publicItems = (items: TestItem[]) => items.map(({ text, options, level, imageUrl }) => ({ text, options, level, imageUrl: imageUrl ?? null }));
/** To'g'ri javob chiqarilmasdan oldin: xodimga faqat tugagandan keyin ko'rsatiladi. */
const mistakesOf = (items: TestItem[], answers: (number | null)[]) => items.flatMap((item, i) => answers[i] === item.correct ? [] : [{
  text: item.text, yourAnswer: answers[i] === null ? null : item.options[answers[i] as number], correctAnswer: item.options[item.correct], explanation: item.explanation ?? null,
}]);

@Injectable()
export class HrTestsService {
  constructor(private readonly dataSource: DataSource, private readonly probation: HrProbationService) {}

  async results(filter: { employeeId?: number; limit?: number }) {
    const params: unknown[] = []; let where = `t.status = 'done'`;
    if (filter.employeeId) { params.push(filter.employeeId); where += ` AND t.employee_id = $${params.length}`; }
    params.push(Math.min(filter.limit ?? 100, 300));
    return this.dataSource.query(
      `SELECT t.id, t.employee_id AS "employeeId", trim(concat_ws(' ', e.last_name, e.first_name)) AS "employeeName",
              d.name AS "departmentName", t.paper_title AS "paperTitle", t.kind, t.percent, t.level, t.passed, t.correct_count AS correct, t.total, t.finished_at AS "finishedAt"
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
      ? Number((await this.dataSource.query(
        `SELECT count(DISTINCT p.id)::int AS n FROM hr_test_papers p JOIN hr_test_questions q ON q.paper_id = p.id AND q.is_active
          WHERE p.department_id = $1 AND p.status = 'published'`, [emp.departmentId]))[0].n)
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
    const [existing] = await this.dataSource.query(
      `SELECT id, kind, items, paper_title AS "paperTitle", duration_min AS "durationMin", EXTRACT(EPOCH FROM now() - started_at)::int AS "elapsedSec" FROM hr_tests WHERE employee_id = $1 AND status = 'active'`, [employeeId]);
    if (existing) return { id: existing.id as number, kind: existing.kind as Kind, paperTitle: existing.paperTitle as string | null, durationMin: existing.durationMin as number | null, elapsedSec: existing.elapsedSec as number, items: publicItems(existing.items as TestItem[]) };

    const state = await this.due(employeeId);
    if (!state.hasBank) throw new BadRequestException('Sizning bölim uçun nashr qilingan test yöq');
    if (kind === 'probation' ? !state.probationFinal : !state.periodic) throw new BadRequestException('Hozir bu test topşirilmaydi');

    const pay = await this.probation.resolveForEmployee(employeeId);
    // Bölimdagi nashr qilingan varaqlardan tasodifiy biri; xodim oxirgi 3 testda ko'rmaganlari afzal.
    const papers = (await this.dataSource.query(
      `SELECT p.id, p.title, p.duration_min AS "durationMin", p.pass_percent AS "passPercent", p.question_count AS "questionCount"
         FROM hr_test_papers p WHERE p.department_id = $1 AND p.status = 'published'
          AND EXISTS (SELECT 1 FROM hr_test_questions q WHERE q.paper_id = p.id AND q.is_active)`, [emp.departmentId])) as
      { id: number; title: string; durationMin: number | null; passPercent: number | null; questionCount: number | null }[];
    const recent = await this.dataSource.query(`SELECT items, paper_id AS "paperId" FROM hr_tests WHERE employee_id = $1 ORDER BY started_at DESC LIMIT 3`, [employeeId]);
    const recentPapers = new Set<number>(recent.map((r: { paperId: number | null }) => r.paperId).filter((x: number | null): x is number => x !== null));
    const fresh = papers.filter((p) => !recentPapers.has(p.id));
    const pool = fresh.length ? fresh : papers;
    const paper = pool[Math.floor(Math.random() * pool.length)];

    const n = paper.questionCount ?? pay.testQuestionCount.value ?? 5;
    const passPercent = paper.passPercent ?? pay.passPercent.value ?? 80;
    const bank = (await this.dataSource.query(
      `SELECT id, level, text, options, correct, image_url AS "imageUrl", explanation FROM hr_test_questions WHERE paper_id = $1 AND is_active`, [paper.id],
    )) as BankQuestion[];
    const seen = new Set<number>(recent.flatMap((r: { items: TestItem[] }) => r.items.map((i) => i.qid)));
    const items = buildItems(pickQuestions(bank, n, seen));
    const [probation] = kind === 'probation' ? await this.dataSource.query(`SELECT id FROM hr_probations WHERE employee_id = $1 AND status = 'active'`, [employeeId]) : [];
    try {
      const rows = await this.dataSource.query(
        `INSERT INTO hr_tests (employee_id, kind, probation_id, items, total, pass_percent, paper_id, paper_title, duration_min)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
        [employeeId, kind, probation?.id ?? null, JSON.stringify(items), items.length, passPercent, paper.id, paper.title, paper.durationMin],
      );
      return { id: rows[0].id as number, kind, paperTitle: paper.title, durationMin: paper.durationMin, elapsedSec: 0, items: publicItems(items) };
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
    return { id: testId, correct, total, percent, level, passed, passPercent: test.passPercent as number, mistakes: mistakesOf(items, clean) };
  }
}
