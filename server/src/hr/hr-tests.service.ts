import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { returnedRows } from '../common/returned-rows.js';
import { tashkentClock } from './hr-attendance-logic.js';
import { HrProbationService } from './hr-probation.service.js';
import { HrNotifyService } from './hr-notify.service.js';
import { applicationText, examAssignedText, leaveDecisionText, leaveRequestText, suspiciousReasons, suspiciousText } from './hr-notify-logic.js';
import { buildItems, cleanAnswers, computeLevel, gradeTest, isAutoCorrect, isPeriodicDue, kindOf, pickQuestions, shuffle, type Answer, type BankQuestion, type TestItem } from './hr-test-logic.js';
import { allocateTopics, lessonOfQid, lessonQid, weakTopics } from './hr-probation-logic.js';
import type { QuizQuestion } from './hr-course-logic.js';
import type { GradeItemDto } from './dto/test.dto.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { likeTerm } from '../common/pagination.js';

type Kind = 'probation' | 'periodic' | 'assigned';
/** Mijozga javobsiz yuboriladigan savol (to'g'ri javob serverda qoladi). */
export const publicItems = (items: TestItem[]) => items.map((item) => ({ text: item.text, options: item.options, level: item.level, imageUrl: item.imageUrl ?? null, kind: kindOf(item) }));
/** To'g'ri javob chiqarilmasdan oldin: xodimga faqat tugagandan keyin ko'rsatiladi. */
const mistakesOf = (items: TestItem[], answers: Answer[]) => items.flatMap((item, i) => {
  const kind = kindOf(item);
  if (kind === 'open' || isAutoCorrect(item, answers[i])) return [];
  const a = answers[i];
  return [{
    text: item.text,
    yourAnswer: a === null ? null : kind === 'mcq' ? item.options[a as number] : String(a),
    correctAnswer: kind === 'mcq' ? item.options[item.correct] : (item.answer ?? '').split(/[;\n|]/)[0].trim(),
    explanation: item.explanation ?? null,
  }];
});

@Injectable()
export class HrTestsService {
  constructor(private readonly dataSource: DataSource, private readonly probation: HrProbationService, private readonly notify: HrNotifyService) {}

  async results(filter: { employeeId?: number; limit?: number }, scope?: FilialScope) {
    const params: unknown[] = []; let where = `t.status = 'done'`;
    if (scope && !scope.all) { params.push(scope.ids); where += ` AND ${this.scopeSql(scope, `$${params.length}`)}`; }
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
      `SELECT id, status, department_id AS "departmentId", position_id AS "positionId", to_char(hire_date, 'YYYY-MM-DD') AS "hireDate" FROM employees WHERE id = $1`, [employeeId]);
    if (!rows.length || rows[0].status === 'dismissed') throw new NotFoundException('Xodim topilmadi');
    return rows[0] as { id: number; status: string; departmentId: number | null; positionId: number | null; hireDate: string | null };
  }

  /** Xodimning bölimi (va lavozimi) uchun nashr qilingan, savoli bor varaqlar. Maqsad: ishga qabul yoki davriy. */
  private async papersFor(emp: { departmentId: number | null; positionId: number | null }, purpose: 'hiring' | 'periodic') {
    if (!emp.departmentId) return [];
    return (await this.dataSource.query(
      `SELECT p.id, p.title, p.duration_min AS "durationMin", p.pass_percent AS "passPercent", p.question_count AS "questionCount"
         FROM hr_test_papers p
        WHERE p.department_id = $1 AND p.status = 'published' AND p.purpose = $2 AND (p.position_id IS NULL OR p.position_id = $3)
          AND EXISTS (SELECT 1 FROM hr_test_questions q WHERE q.paper_id = p.id AND q.is_active)`,
      [emp.departmentId, purpose, emp.positionId])) as
      { id: number; title: string; durationMin: number | null; passPercent: number | null; questionCount: number | null }[];
  }

  /** Xodimga hozir qaysi test ochiq: yakuniy (sinov kunlari tugagan) yoki davriy (vaqti kelgan). */
  async due(employeeId: number, now = new Date()) {
    const emp = await this.employeeRow(employeeId);
    const pay = await this.probation.resolveForEmployee(employeeId);
    const periodicBank = (await this.papersFor(emp, 'periodic')).length;
    const [grading] = await this.dataSource.query(`SELECT id FROM hr_tests WHERE employee_id = $1 AND status = 'grading' LIMIT 1`, [employeeId]);
    const [active] = await this.dataSource.query(`SELECT id, kind FROM hr_tests WHERE employee_id = $1 AND status = 'active' AND kind <> 'guide'`, [employeeId]);
    const [assigned] = await this.dataSource.query(
      `SELECT a.id, p.title AS "paperTitle", p.duration_min AS "durationMin"
         FROM hr_test_assignments a JOIN hr_test_papers p ON p.id = a.paper_id
        WHERE a.employee_id = $1 AND a.status = 'pending' AND p.status = 'published' LIMIT 1`, [employeeId]);
    const [last] = await this.dataSource.query(
      `SELECT kind, percent, level, passed, to_char(finished_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM-DD') AS "date"
         FROM hr_tests WHERE employee_id = $1 AND status = 'done' ORDER BY finished_at DESC LIMIT 1`, [employeeId]);
    const [round] = await this.dataSource.query(
      `SELECT p.days, (SELECT count(*)::int FROM hr_probation_payments x WHERE x.probation_id = p.id) AS paid,
              EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(p.test_plan, '[]'::jsonb)) x
                        JOIN hr_guide_lessons l ON l.id = (x->>'lessonId')::int
                        JOIN hr_guides g ON g.id = l.guide_id AND g.is_published
                       WHERE jsonb_array_length(coalesce(l.quiz, '[]'::jsonb)) > 0) AS "hasPlan"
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
      hasBank: periodicBank > 0 || !!assigned || !!round?.hasPlan,
      /** Imtihonchi yoki HR tayinlagan imtihon (aniq varaq). */
      assigned: assigned && !grading ? { id: assigned.id as number, paperTitle: assigned.paperTitle as string, durationMin: assigned.durationMin as number | null } : null,
      /** Yozma javoblari baholanishini kutayotgan test bor: yangisi boshlanmaydi. */
      grading: !!grading,
      probationFinal: probationFinal && !!round?.hasPlan && !grading,
      periodic: periodic && periodicBank > 0 && !grading,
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
    if (state.grading) throw new BadRequestException('Oldingi testning yozma javoblari hali baholanmagan');
    if (!state.hasBank) throw new BadRequestException('Sizning bölim uçun nashr qilingan test yöq');
    if (kind === 'assigned' ? !state.assigned : kind === 'probation' ? !state.probationFinal : !state.periodic) throw new BadRequestException('Hozir bu test topşirilmaydi');

    const pay = await this.probation.resolveForEmployee(employeeId);
    if (kind === 'probation') {
      // Sinov testi faqat HR rejasidan (yo'riqnoma darslari savollari); alohida sinov test varag'i yo'q.
      const planned = await this.startFromPlan(employeeId, pay.passPercent.value ?? 80);
      if (planned) return planned;
      throw new BadRequestException('Sinov testi rejasi tuzilmagan: HR yo‘riqnoma darslaridan mavzu tanlasin.');
    }
    // Bölimdagi nashr qilingan varaqlardan tasodifiy biri; xodim oxirgi 3 testda ko'rmaganlari afzal.
    const [assignment] = kind === 'assigned'
      ? await this.dataSource.query(
        `SELECT a.id, p.id AS "paperId", p.title, p.duration_min AS "durationMin", p.pass_percent AS "passPercent", p.question_count AS "questionCount"
           FROM hr_test_assignments a JOIN hr_test_papers p ON p.id = a.paper_id
          WHERE a.employee_id = $1 AND a.status = 'pending' AND p.status = 'published' LIMIT 1`, [employeeId])
      : [];
    const papers = kind === 'assigned'
      ? [{ id: assignment.paperId as number, title: assignment.title as string, durationMin: assignment.durationMin as number | null, passPercent: assignment.passPercent as number | null, questionCount: assignment.questionCount as number | null }]
      : await this.papersFor(emp, 'periodic');
    const recent = await this.dataSource.query(`SELECT items, paper_id AS "paperId" FROM hr_tests WHERE employee_id = $1 ORDER BY started_at DESC LIMIT 3`, [employeeId]);
    const recentPapers = new Set<number>(recent.map((r: { paperId: number | null }) => r.paperId).filter((x: number | null): x is number => x !== null));
    const fresh = papers.filter((p) => !recentPapers.has(p.id));
    const pool = fresh.length ? fresh : papers;
    if (!pool.length) throw new BadRequestException('Sizning bölim uçun nashr qilingan test yöq');
    const paper = pool[Math.floor(Math.random() * pool.length)];

    const n = paper.questionCount ?? pay.testQuestionCount.value ?? 5;
    const passPercent = paper.passPercent ?? pay.passPercent.value ?? 80;
    const bank = (await this.dataSource.query(
      `SELECT id, level, text, options, correct, image_url AS "imageUrl", explanation, kind, answer FROM hr_test_questions WHERE paper_id = $1 AND is_active`, [paper.id],
    )) as BankQuestion[];
    const seen = new Set<number>(recent.flatMap((r: { items: TestItem[] }) => r.items.map((i) => i.qid)));
    const items = buildItems(pickQuestions(bank, n, seen));
    try {
      const rows = await this.dataSource.query(
        `INSERT INTO hr_tests (employee_id, kind, probation_id, items, total, pass_percent, paper_id, paper_title, duration_min)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
        [employeeId, kind, null, JSON.stringify(items), items.length, passPercent, paper.id, paper.title, paper.durationMin],
      );
      if (assignment) await this.dataSource.query(`UPDATE hr_test_assignments SET status = 'started', test_id = $2 WHERE id = $1`, [assignment.id, rows[0].id]);
      return { id: rows[0].id as number, kind, paperTitle: paper.title, durationMin: paper.durationMin, elapsedSec: 0, items: publicItems(items) };
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') throw new ConflictException('Test allaqachon boşlangan');
      throw error;
    }
  }

  /**
   * Sinov testi HR rejasidan: har yo'riqnoma darsidan rejadagi son, oldingi urinishlarda zaif chiqqan darslardan
   * ko'proq (jami o'zgarmaydi). Reja yo'q yoki darslarda savol qolmagan bo'lsa null.
   */
  private async startFromPlan(employeeId: number, passPercent: number) {
    const [round] = await this.dataSource.query(
      `SELECT id, test_plan AS "testPlan" FROM hr_probations WHERE employee_id = $1 AND status = 'active'`, [employeeId]);
    const plan = ((round?.testPlan ?? []) as { lessonId?: number; count: number }[]).filter((p): p is { lessonId: number; count: number } => typeof p.lessonId === 'number');
    if (!plan.length) return null;
    const lessons = (await this.dataSource.query(
      `SELECT l.id, l.quiz FROM hr_guide_lessons l JOIN hr_guides g ON g.id = l.guide_id
        WHERE g.is_published AND l.id = ANY($1::int[])`, [plan.map((p) => p.lessonId)],
    )) as { id: number; quiz: QuizQuestion[] | null }[];
    const byLesson = new Map<number, BankQuestion[]>(lessons.map((l) => [
      l.id, (l.quiz ?? []).map((q, i) => ({ id: lessonQid(l.id, i), level: null, text: q.text, options: q.options, correct: q.correct })),
    ]));
    const previous = (await this.dataSource.query(
      `SELECT items, answers FROM hr_tests WHERE employee_id = $1 AND kind = 'probation' AND status = 'done' ORDER BY finished_at DESC LIMIT 5`, [employeeId],
    )) as { items: TestItem[]; answers: Answer[] | null }[];
    const qids = [...new Set(previous.flatMap((t) => t.items.map((i) => i.qid)))];
    const lessonOf = new Map<number, number>();
    for (const qid of qids) { const lesson = lessonOfQid(qid); if (lesson !== undefined) lessonOf.set(qid, lesson); }
    const allocation = allocateTopics(plan.map((p) => ({ paperId: p.lessonId, count: p.count, available: byLesson.get(p.lessonId)?.length ?? 0 })), weakTopics(previous, lessonOf));
    if (!allocation.length) return null;
    const seen = new Set<number>(qids);
    const items = buildItems(shuffle(allocation.flatMap((a) => pickQuestions(byLesson.get(a.paperId) ?? [], a.count, seen))));
    const title = 'Sinov testi (yo‘riqnoma darslaridan)';
    try {
      const rows = await this.dataSource.query(
        `INSERT INTO hr_tests (employee_id, kind, probation_id, items, total, pass_percent, paper_id, paper_title, duration_min)
         VALUES ($1, 'probation', $2, $3, $4, $5, NULL, $6, NULL) RETURNING id`,
        [employeeId, round.id, JSON.stringify(items), items.length, passPercent, title],
      );
      return { id: rows[0].id as number, kind: 'probation' as Kind, paperTitle: title, durationMin: null, elapsedSec: 0, items: publicItems(items) };
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') throw new ConflictException('Test allaqachon boşlangan');
      throw error;
    }
  }

  async finish(employeeId: number, testId: number, answers: Answer[]) {
    const [test] = await this.dataSource.query(
      `SELECT id, items, pass_percent AS "passPercent" FROM hr_tests WHERE id = $1 AND employee_id = $2 AND status = 'active'`, [testId, employeeId]);
    if (!test) throw new NotFoundException('Faol test topilmadi');
    const items = test.items as TestItem[];
    const clean = cleanAnswers(items, answers);
    const { correct, total, percent, open, pending } = gradeTest(items, clean);
    const level = computeLevel(items, clean, test.passPercent);
    if (pending) {
      // Yozma javoblar bor: natija baholovchi ball qo'ygandan keyin chiqadi.
      await this.dataSource.query(
        `UPDATE hr_tests SET status = 'grading', answers = $2, auto_correct = $3, correct_count = $3, level = $4, finished_at = now() WHERE id = $1`,
        [testId, JSON.stringify(clean), correct, level],
      );
      return { id: testId, status: 'grading' as const, correct, total, open, percent: null, level, passed: null, passPercent: test.passPercent as number, mistakes: mistakesOf(items, clean) };
    }
    const passed = percent >= test.passPercent;
    await this.dataSource.query(
      `UPDATE hr_tests SET status = 'done', answers = $2, correct_count = $3, auto_correct = $3, percent = $4, level = $5, passed = $6, finished_at = now() WHERE id = $1`,
      [testId, JSON.stringify(clean), correct, percent, level, passed],
    );
    await this.dataSource.query(`UPDATE hr_guide_exam_assignments SET status = 'done' WHERE test_id = $1 AND status = 'started'`, [testId]);
    return { id: testId, status: 'done' as const, correct, total, open: 0, percent, level, passed, passPercent: test.passPercent as number, mistakes: mistakesOf(items, clean) };
  }

  // ---- Yozma javoblarni baholash (HR / imtihonchi) ----

  /** Imtihonchi faqat o'z filiali xodimlarining testlarini ko'radi; HR va superadmin hammasini. */
  private scopeSql(scope: FilialScope, param: string): string {
    return scope.all ? `(e.filial_id = ANY(${param}::int[]) OR e.filial_id IS NULL)` : `e.filial_id = ANY(${param}::int[])`;
  }

  // ---- Imtihon tayinlash (HR / imtihonchi) ----

  /** Tayinlash uchun xodimlar: faqat ism, bölim va filial (shaxsiy ma'lumotsiz). */
  async assignableEmployees(scope: FilialScope, search?: string) {
    const params: unknown[] = [scope.ids];
    let where = `e.status IN ('active', 'probation') AND ${this.scopeSql(scope, '$1')}`;
    const q = (search ?? '').trim();
    if (q) { params.push(likeTerm(q)); where += ` AND tt_fold(concat_ws(' ', e.last_name, e.first_name, e.middle_name)) LIKE $${params.length}`; }
    return this.dataSource.query(
      `SELECT e.id, trim(concat_ws(' ', e.last_name, e.first_name)) AS "name", e.department_id AS "departmentId", d.name AS "departmentName", f.name AS "filialName"
         FROM employees e LEFT JOIN hr_departments d ON d.id = e.department_id LEFT JOIN filials f ON f.id = e.filial_id
        WHERE ${where} ORDER BY e.last_name, e.first_name LIMIT 60`, params);
  }

  /** Kutilayotgan va oxirgi tayinlashlar. */
  async assignments(scope: FilialScope) {
    return this.dataSource.query(
      `SELECT a.id, a.employee_id AS "employeeId", trim(concat_ws(' ', e.last_name, e.first_name)) AS "employeeName", d.name AS "departmentName",
              p.title AS "paperTitle", a.status, a.created_at AS "createdAt", t.status AS "testStatus", t.percent, t.passed
         FROM hr_test_assignments a
         JOIN employees e ON e.id = a.employee_id JOIN hr_test_papers p ON p.id = a.paper_id
         LEFT JOIN hr_departments d ON d.id = e.department_id LEFT JOIN hr_tests t ON t.id = a.test_id
        WHERE a.status <> 'cancelled' AND ${this.scopeSql(scope, '$1')}
        ORDER BY (a.status = 'pending') DESC, a.created_at DESC LIMIT 100`, [scope.ids]);
  }

  async assign(paperId: number, employeeIds: number[], userId: number, scope: FilialScope) {
    const [paper] = await this.dataSource.query(
      `SELECT p.id FROM hr_test_papers p
        WHERE p.id = $1 AND p.status = 'published' AND EXISTS (SELECT 1 FROM hr_test_questions q WHERE q.paper_id = p.id AND q.is_active)`, [paperId]);
    if (!paper) throw new BadRequestException('Varaq nashr qilinmagan yoki savolsiz');
    const emps = await this.dataSource.query(
      `SELECT e.id FROM employees e WHERE e.id = ANY($1::int[]) AND e.status IN ('active', 'probation') AND ${this.scopeSql(scope, '$2')}`, [employeeIds, scope.ids]);
    if (!emps.length) throw new NotFoundException('Xodim topilmadi');
    let created = 0;
    const notifyIds: number[] = [];
    for (const e of emps as { id: number }[]) {
      const rows = await this.dataSource.query(
        `INSERT INTO hr_test_assignments (employee_id, paper_id, assigned_by) VALUES ($1, $2, $3) ON CONFLICT (employee_id) WHERE status = 'pending' DO NOTHING RETURNING id`,
        [e.id, paperId, userId]);
      created += rows.length;
      if (rows.length) notifyIds.push(e.id);
    }
    if (notifyIds.length) {
      const [title] = await this.dataSource.query(`SELECT title FROM hr_test_papers WHERE id = $1`, [paperId]);
      void this.notify.toEmployees(notifyIds, examAssignedText(title?.title ?? 'Imtihon'));
    }
    return { created, skipped: emps.length - created, missing: employeeIds.length - emps.length };
  }

  async cancelAssignment(id: number, scope: FilialScope) {
    const rows = returnedRows(await this.dataSource.query(
      `UPDATE hr_test_assignments a SET status = 'cancelled' FROM employees e
        WHERE a.id = $1 AND a.status = 'pending' AND e.id = a.employee_id AND ${this.scopeSql(scope, '$2')} RETURNING a.id`, [id, scope.ids]));
    if (!rows.length) throw new NotFoundException('Tayinlash topilmadi');
    return { ok: true };
  }

  /** Baholash kutayotgan testlar. */
  async gradingQueue(scope: FilialScope) {
    return this.dataSource.query(
      `SELECT t.id, t.employee_id AS "employeeId", trim(concat_ws(' ', e.last_name, e.first_name)) AS "employeeName", d.name AS "departmentName",
              t.paper_title AS "paperTitle", t.kind, t.finished_at AS "finishedAt",
              (SELECT count(*)::int FROM jsonb_array_elements(t.items) i WHERE i->>'kind' = 'open') AS "openCount"
         FROM hr_tests t JOIN employees e ON e.id = t.employee_id LEFT JOIN hr_departments d ON d.id = e.department_id
        WHERE t.status = 'grading' AND ${this.scopeSql(scope, '$1')} ORDER BY t.finished_at LIMIT 200`, [scope.ids]);
  }

  /** Baholash oynasi: faqat yozma savollar, xodim javobi va baholash ko'rsatmasi. */
  async gradingDetail(testId: number, scope: FilialScope) {
    const [test] = await this.dataSource.query(
      `SELECT t.id, t.items, t.answers, t.paper_title AS "paperTitle", t.status, trim(concat_ws(' ', e.last_name, e.first_name)) AS "employeeName"
         FROM hr_tests t JOIN employees e ON e.id = t.employee_id WHERE t.id = $1 AND ${this.scopeSql(scope, '$2')}`, [testId, scope.ids]);
    if (!test) throw new NotFoundException('Test topilmadi');
    const items = test.items as TestItem[]; const answers = (test.answers ?? []) as Answer[];
    return {
      id: test.id as number, status: test.status as string, employeeName: test.employeeName as string, paperTitle: test.paperTitle as string | null,
      open: items.flatMap((item, index) => kindOf(item) === 'open' ? [{ index, text: item.text, imageUrl: item.imageUrl ?? null, rubric: item.answer ?? null, answer: typeof answers[index] === 'string' ? answers[index] : null }] : []),
    };
  }

  /** Hamma yozma savolga ball qo'yiladi: natija hisoblanadi va test yakunlanadi. */
  async grade(testId: number, grades: GradeItemDto[], userId: number, scope: FilialScope) {
    const [test] = await this.dataSource.query(
      `SELECT t.id, t.items, t.answers, t.pass_percent AS "passPercent" FROM hr_tests t JOIN employees e ON e.id = t.employee_id
        WHERE t.id = $1 AND t.status = 'grading' AND ${this.scopeSql(scope, '$2')}`, [testId, scope.ids]);
    if (!test) throw new NotFoundException('Baholash kutayotgan test topilmadi');
    const items = test.items as TestItem[]; const answers = (test.answers ?? []) as Answer[];
    const scores: (number | null)[] = items.map(() => null);
    for (const g of grades) {
      if (g.index >= items.length || kindOf(items[g.index]) !== 'open') throw new BadRequestException(`${g.index + 1}-savol yozma savol emas`);
      scores[g.index] = g.score;
    }
    const missing = items.findIndex((item, i) => kindOf(item) === 'open' && scores[i] === null);
    if (missing >= 0) throw new BadRequestException(`${missing + 1}-yozma savolga ball qöyilmagan`);
    const { percent } = gradeTest(items, answers, scores);
    const passed = percent >= test.passPercent;
    const stored = grades.map((g) => ({ index: g.index, score: g.score, comment: g.comment?.trim() || null }));
    const rows = returnedRows(await this.dataSource.query(
      `UPDATE hr_tests SET status = 'done', percent = $2, passed = $3, grades = $4, graded_by = $5, graded_at = now()
        WHERE id = $1 AND status = 'grading' RETURNING id`, [testId, percent, passed, JSON.stringify(stored), userId]));
    if (!rows.length) throw new ConflictException('Test allaqachon baholangan');
    return { id: testId, percent, passed };
  }
}
