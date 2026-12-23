import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PushService } from '../push/push.service.js';
import { faultFor, gradeAnswers, levelUnlocked, normalizeQuestions, type TopicQuestion } from './topic-test-logic.js';

const esc = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Mavzu bo'yicha uy vazifasi testlari (3 daraja).
 * Examiner kiritadi, o'quvchi uyda ishlaydi. Past natija: 1–2-daraja — o'qituvchi aybdor, o'quvchi
 * mavzuni qayta o'tish uchun support navbatiga tushadi; 3-daraja — o'quvchi aybdor, unga ogohlantirish.
 */
@Injectable()
export class TopicTestsService {
  private readonly logger = new Logger(TopicTestsService.name);

  constructor(private readonly dataSource: DataSource, private readonly push: PushService) {}

  // ---- Examiner ----

  /** Mavzuning 3 darajadagi testlari (bo'sh darajalar ham qaytadi). */
  async forUnit(unitId: number) {
    const [unit] = await this.dataSource.query(
      `SELECT u.id, u.title, p.subject FROM course_plan_units u JOIN course_plans p ON p.id = u.plan_id WHERE u.id = $1`, [unitId]);
    if (!unit) throw new NotFoundException('Mavzu topilmadi');
    const rows = await this.dataSource.query(
      `SELECT t.id, t.level, t.pass_percent AS "passPercent", t.questions, t.is_published AS "isPublished",
              (SELECT count(*)::int FROM topic_test_attempts a WHERE a.test_id = t.id) AS attempts
         FROM topic_tests t WHERE t.unit_id = $1 ORDER BY t.level`, [unitId]);
    const levels = [1, 2, 3].map((level) => rows.find((r: { level: number }) => r.level === level)
      ?? { id: null, level, passPercent: 60, questions: [], isPublished: false, attempts: 0 });
    return { unit, levels };
  }

  /** Bir darajadagi testni saqlaydi (yaratadi yoki yangilaydi). */
  async save(unitId: number, level: number, body: { passPercent?: unknown; questions?: unknown; isPublished?: unknown }, userId: number) {
    if (![1, 2, 3].includes(level)) throw new BadRequestException('Daraja 1, 2 yoki 3 bölişi kerak');
    let questions: TopicQuestion[];
    try { questions = normalizeQuestions(body.questions); } catch (e) { throw new BadRequestException((e as Error).message); }
    const pass = Number(body.passPercent);
    if (!Number.isInteger(pass) || pass < 1 || pass > 100) throw new BadRequestException('Ötiş foizi 1 dan 100 gaça bölsin');
    const publish = body.isPublished === true;
    if (publish && questions.length === 0) throw new BadRequestException('Naşr qiliş uçun kamida bitta savol kerak');
    const [unit] = await this.dataSource.query(`SELECT id FROM course_plan_units WHERE id = $1`, [unitId]);
    if (!unit) throw new NotFoundException('Mavzu topilmadi');
    const [row] = await this.dataSource.query(
      `INSERT INTO topic_tests (unit_id, level, pass_percent, questions, is_published, created_by) VALUES ($1, $2, $3, $4::jsonb, $5, $6)
       ON CONFLICT (unit_id, level) DO UPDATE SET pass_percent = EXCLUDED.pass_percent, questions = EXCLUDED.questions,
         is_published = EXCLUDED.is_published, updated_at = now()
       RETURNING id`, [unitId, level, pass, JSON.stringify(questions), publish, userId]);
    return { id: row.id as number };
  }

  /** Examiner: mavzu bo'yicha natijalar (kim, qaysi daraja, foiz, aybdor). */
  async results(unitId: number) {
    return this.dataSource.query(
      `SELECT a.id, t.level, s.full_name AS "studentName", g.name AS "groupName", a.correct, a.total, a.percent::float8 AS percent,
              a.passed, a.fault, a.created_at AS "createdAt"
         FROM topic_test_attempts a JOIN topic_tests t ON t.id = a.test_id
         JOIN school_students s ON s.id = a.student_id LEFT JOIN school_groups g ON g.id = a.group_id
        WHERE t.unit_id = $1 ORDER BY a.created_at DESC LIMIT 300`, [unitId]);
  }

  // ---- O'quvchi ----

  private async studentGroup(studentId: number): Promise<number> {
    const [s] = await this.dataSource.query(`SELECT group_id AS "groupId" FROM school_students WHERE id = $1 AND is_active`, [studentId]);
    if (!s?.groupId) throw new ForbiddenException('Guruhingiz topilmadi');
    return s.groupId as number;
  }

  /** O'quvchi guruhida o'tilgan mavzular bo'yicha nashr qilingan testlar va o'z natijalari. */
  async forStudent(studentId: number) {
    const groupId = await this.studentGroup(studentId);
    const rows = await this.dataSource.query(
      `WITH taught AS (
         SELECT l.unit_id, max(l.lesson_date) AS last_date FROM lesson_plans l
          WHERE l.group_id = $2 AND l.unit_id IS NOT NULL AND l.lesson_date <= CURRENT_DATE GROUP BY l.unit_id)
       SELECT u.id AS "unitId", u.title, u.position, to_char(tg.last_date, 'YYYY-MM-DD') AS "lessonDate",
              t.id AS "testId", t.level, t.pass_percent AS "passPercent", jsonb_array_length(t.questions) AS "questionCount",
              a.percent::float8 AS percent, a.passed, a.fault, a.correct, a.total
         FROM taught tg JOIN course_plan_units u ON u.id = tg.unit_id
         JOIN topic_tests t ON t.unit_id = u.id AND t.is_published
         LEFT JOIN topic_test_attempts a ON a.test_id = t.id AND a.student_id = $1
        ORDER BY tg.last_date DESC, u.position, t.level`, [studentId, groupId]);
    const units = new Map<number, { unitId: number; title: string; lessonDate: string; levels: unknown[] }>();
    for (const r of rows as Array<Record<string, unknown> & { unitId: number; level: number; percent: number | null }>) {
      const unit = units.get(r.unitId) ?? { unitId: r.unitId, title: r.title as string, lessonDate: r.lessonDate as string, levels: [] };
      units.set(r.unitId, unit);
      unit.levels.push({
        testId: r.testId, level: r.level, passPercent: r.passPercent, questionCount: r.questionCount,
        done: r.percent !== null, percent: r.percent, passed: r.passed, fault: r.fault, correct: r.correct, total: r.total,
      });
    }
    // Daraja oldingisi ishlangandan keyin ochiladi.
    for (const unit of units.values()) {
      const levels = unit.levels as Array<{ level: number; done: boolean; locked?: boolean }>;
      const done = new Set(levels.filter((l) => l.done).map((l) => l.level));
      const published = new Set(levels.map((l) => l.level));
      for (const l of levels) l.locked = !levelUnlocked(l.level, done, published);
    }
    return [...units.values()];
  }

  /** Testni ochadi: savollar to'g'ri javobsiz. */
  async open(studentId: number, testId: number) {
    const test = await this.testForStudent(studentId, testId);
    const questions = (test.questions as TopicQuestion[]).map((q) => ({ text: q.text, options: q.options }));
    return { testId, level: test.level, title: test.title, passPercent: test.passPercent, questions };
  }

  private async testForStudent(studentId: number, testId: number) {
    const groupId = await this.studentGroup(studentId);
    const [test] = await this.dataSource.query(
      `SELECT t.id, t.level, t.unit_id AS "unitId", t.pass_percent AS "passPercent", t.questions, u.title
         FROM topic_tests t JOIN course_plan_units u ON u.id = t.unit_id
        WHERE t.id = $1 AND t.is_published
          AND EXISTS (SELECT 1 FROM lesson_plans l WHERE l.group_id = $2 AND l.unit_id = t.unit_id AND l.lesson_date <= CURRENT_DATE)`,
      [testId, groupId]);
    if (!test) throw new NotFoundException('Test topilmadi');
    const done = new Set<number>((await this.dataSource.query(
      `SELECT t.level FROM topic_test_attempts a JOIN topic_tests t ON t.id = a.test_id WHERE a.student_id = $1 AND t.unit_id = $2`,
      [studentId, test.unitId])).map((r: { level: number }) => r.level));
    if (done.has(test.level)) throw new ConflictException('Bu testni allaqachon işlagansiz');
    const published = new Set<number>((await this.dataSource.query(
      `SELECT level FROM topic_tests WHERE unit_id = $1 AND is_published`, [test.unitId])).map((r: { level: number }) => r.level));
    if (!levelUnlocked(test.level, done, published)) throw new ForbiddenException('Avval oldingi darajani işlang');
    return { ...test, groupId };
  }

  /** Javoblarni topshiradi: baholanadi, past natija bo'lsa aybdorga qarab support navbati yoki ogohlantirish. */
  async submit(studentId: number, testId: number, answers: unknown) {
    const test = await this.testForStudent(studentId, testId);
    const grade = gradeAnswers(test.questions as TopicQuestion[], answers);
    const passed = grade.percent >= Number(test.passPercent);
    const fault = faultFor(test.level as number, passed);
    let makeupId: number | null = null;
    if (fault === 'teacher') makeupId = await this.sendToSupport(studentId, test.groupId as number, test.unitId as number, test.title as string, test.level as number, grade.percent);
    try {
      await this.dataSource.query(
        `INSERT INTO topic_test_attempts (test_id, student_id, group_id, answers, correct, total, percent, passed, fault, makeup_id)
         VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9, $10)`,
        [testId, studentId, test.groupId, JSON.stringify(Array.isArray(answers) ? answers : []), grade.correct, grade.total, grade.percent, passed, fault, makeupId]);
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ConflictException('Bu testni allaqachon işlagansiz');
      throw error;
    }
    if (fault === 'student') {
      await this.push.notifyStudents([studentId],
        `<b>Ogohlantiriş</b>\n«${esc(test.title as string)}» mavzusi 3-daraja testida natijangiz ${grade.percent} % (kerak: ${test.passPercent} %).\nBu mavzu ustida özingiz köproq işlang.`)
        .catch((e: Error) => this.logger.warn(`Ogohlantiriş yuborilmadi: ${e.message}`));
    }
    return { ...grade, passed, fault, passPercent: test.passPercent };
  }

  /**
   * O'qituvchi aybi: o'quvchi shu mavzuni qayta o'tish uchun support navbatiga tushadi (o'sha mavzu o'tilgan dars bo'yicha).
   * Guruh o'qituvchisi va filial supportlariga xabar boradi.
   */
  private async sendToSupport(studentId: number, groupId: number, unitId: number, title: string, level: number, percent: number): Promise<number | null> {
    const [lesson] = await this.dataSource.query(
      `SELECT l.id, g.filial_id AS "filialId", g.name AS "groupName", tc.user_id AS "teacherUserId", s.full_name AS "studentName"
         FROM lesson_plans l JOIN school_groups g ON g.id = l.group_id
         LEFT JOIN teachers tc ON tc.id = g.teacher_id JOIN school_students s ON s.id = $3
        WHERE l.group_id = $1 AND l.unit_id = $2 AND l.lesson_date <= CURRENT_DATE ORDER BY l.lesson_date DESC LIMIT 1`, [groupId, unitId, studentId]);
    if (!lesson) return null;
    const note = `Mavzu qayta ötiladi: ${level}-daraja testida natija ${percent} %`;
    const [makeup] = await this.dataSource.query(
      `INSERT INTO makeup_lessons (lesson_id, student_id, topic, note) VALUES ($1, $2, $3, $4)
       ON CONFLICT (lesson_id, student_id) DO UPDATE SET status = 'open', support_teacher_id = NULL, scheduled_date = NULL,
         completed_at = NULL, topic = EXCLUDED.topic, note = EXCLUDED.note, updated_at = now()
       WHERE makeup_lessons.status IN ('done', 'cancelled')
       RETURNING id`, [lesson.id, studentId, title, note]);
    const supports: Array<{ id: number }> = await this.dataSource.query(
      `SELECT id FROM users WHERE role = 'support_teacher' AND is_active AND (filial_id IS NULL OR filial_id = $1)`, [lesson.filialId]);
    const body = `${lesson.studentName} · ${lesson.groupName}: «${title}» ${level}-daraja testidan ${percent} % oldi. Mavzuni qayta ötib bering.`;
    for (const s of supports) {
      await this.dataSource.query(`INSERT INTO user_notifications (user_id, kind, title, body) VALUES ($1, 'makeup_open', $2, $3)`,
        [s.id, `Mavzu qayta ötiladi: ${lesson.studentName}`, body]);
    }
    if (lesson.teacherUserId) {
      await this.dataSource.query(`INSERT INTO user_notifications (user_id, kind, title, body) VALUES ($1, 'topic_test_fail', $2, $3)`,
        [lesson.teacherUserId, `Mavzu testida past natija: ${lesson.studentName}`,
          `«${title}» ${level}-daraja testida ${percent} %. Mavzu yaxşi özlaştirilmagan: öquvçi qayta ötiş uçun supportga yuborildi.`]);
    }
    return (makeup?.id as number | undefined) ?? null;
  }
}
