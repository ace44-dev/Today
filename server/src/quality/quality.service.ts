import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { AiChatService } from '../ai/ai-chat.service.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { userInScope } from '../filials/user-scope.js';
import {
  SCORE_KEYS, aiWeek, editableWeeks, fallbackTask, updatedRows, lowScores, parseAiTasks, validateAnswers, cleanComment, freeCommentRef, FREE_COMMENTS_PER_DAY, weekStart, type ScoreKey,
} from './quality-logic.js';

export type FeedbackTarget = 'lesson' | 'support' | 'manager' | 'accountant';
const TARGETS: FeedbackTarget[] = ['lesson', 'support', 'manager', 'accountant'];
const TZ = `'Asia/Tashkent'`;
const TODAY_SQL = `(now() AT TIME ZONE ${TZ})::date`;

type Pending = { target: FeedbackTarget; refId: string; title: string; subjectName: string | null; subjectUserId: number | null };

function todayIso(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date());
}
function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * 7-blok: o'quvchi so'rovnomasi, xodimning haftalik so'rovnomasi, AI topshiriqlar va "Sifat" hisoboti.
 * Soatlik sweep: joriy hafta qatorlarini yaratadi va o'tgan hafta uchun topshiriqlarni tushiradi.
 */
@Injectable()
export class QualityService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QualityService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly db: DataSource, private readonly ai: AiChatService) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test' || process.env.VITEST) return;
    const run = () => { void this.sweep().catch((e: Error) => this.logger.warn(`Sifat sweep: ${e.message}`)); };
    setTimeout(run, 60_000).unref();
    this.timer = setInterval(run, 60 * 60_000);
    this.timer.unref();
  }

  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  async settings() {
    const [s] = await this.db.query(
      `SELECT coin_per_survey AS "coinPerSurvey", slot_capacity AS "slotCapacity" FROM quality_settings WHERE id = 1`);
    return (s ?? { coinPerSurvey: 2, slotCapacity: 3 }) as { coinPerSurvey: number; slotCapacity: number };
  }

  async saveSettings(body: { coinPerSurvey?: number; slotCapacity?: number }) {
    const cur = await this.settings();
    const coin = body.coinPerSurvey ?? cur.coinPerSurvey;
    const cap = body.slotCapacity ?? cur.slotCapacity;
    if (!Number.isInteger(coin) || coin < 0 || coin > 100) throw new BadRequestException('Coin 0–100 oraliğida bölsin');
    if (!Number.isInteger(cap) || cap < 1 || cap > 30) throw new BadRequestException('Slot siğimi 1–30 bölsin');
    await this.db.query(`UPDATE quality_settings SET coin_per_survey = $1, slot_capacity = $2, updated_at = now() WHERE id = 1`, [coin, cap]);
    return this.settings();
  }

  // ---------- Savollar ----------
  questions() {
    return this.db.query(`SELECT id, target, text, position, is_active AS "isActive" FROM feedback_questions ORDER BY target, position, id`);
  }

  async addQuestion(body: { target?: string; text?: string }) {
    const target = body.target as FeedbackTarget;
    const text = (body.text ?? '').trim();
    if (!TARGETS.includes(target)) throw new BadRequestException('Notögri bölim');
    if (text.length < 3 || text.length > 300) throw new BadRequestException('Savol 3–300 belgi bölsin');
    const [row] = await this.db.query(
      `INSERT INTO feedback_questions (target, text, position)
       VALUES ($1, $2, coalesce((SELECT max(position) FROM feedback_questions WHERE target = $1), 0) + 1) RETURNING id`, [target, text]);
    return row;
  }

  async updateQuestion(id: number, body: { text?: string; isActive?: boolean }) {
    const text = body.text?.trim();
    if (text !== undefined && (text.length < 3 || text.length > 300)) throw new BadRequestException('Savol 3–300 belgi bölsin');
    const [row] = updatedRows<{ id: number }>(await this.db.query(
      `UPDATE feedback_questions SET text = coalesce($2, text), is_active = coalesce($3, is_active) WHERE id = $1 RETURNING id`,
      [id, text ?? null, typeof body.isActive === 'boolean' ? body.isActive : null]));
    if (!row) throw new NotFoundException('Savol topilmadi');
    return row;
  }

  // ---------- O'quvchi so'rovnomasi ----------
  private async pendingItems(studentId: number): Promise<Pending[]> {
    // Guruhdan chiqqan (nofaol) o'quvchi so'rovnoma to'ldirmaydi va coin olmaydi.
    const [student] = await this.db.query(`SELECT 1 FROM school_students WHERE id = $1 AND is_active`, [studentId]);
    if (!student) return [];
    const lessons: Array<{ ref: string; date: string; topic: string | null; groupName: string; subject: number | null; subjectName: string | null }> = await this.db.query(
      `SELECT lp.id::text AS ref, to_char(lp.lesson_date, 'DD.MM') AS date, lp.topic, sg.name AS "groupName",
              w.id AS subject, u.full_name AS "subjectName"
         FROM lesson_journal_entries e
         JOIN lesson_plans lp ON lp.id = e.lesson_id
         JOIN school_groups sg ON sg.id = lp.group_id
         LEFT JOIN teachers t ON t.id = sg.teacher_id
         -- Baho o'sha kuni darsni haqiqatan o'tganga: "Darsni boşladim" bosgan, bo'lmasa jurnalni yozgan o'qituvchi, bo'lmasa guruh o'qituvchisi.
         CROSS JOIN LATERAL (SELECT coalesce(
           (SELECT tl.teacher_user_id FROM teacher_lessons tl
             WHERE tl.group_id = sg.admin_group_id AND tl.lesson_date = lp.lesson_date AND tl.started_at IS NOT NULL ORDER BY tl.start_time LIMIT 1),
           (SELECT cu.id FROM users cu WHERE cu.id = lp.created_by AND cu.role = 'teacher'),
           t.user_id) AS id) w
         LEFT JOIN users u ON u.id = w.id
        WHERE e.student_id = $1 AND e.attendance IN ('present', 'late')
          AND lp.lesson_date BETWEEN ${TODAY_SQL} - 3 AND ${TODAY_SQL}
          AND NOT EXISTS (SELECT 1 FROM feedback_responses f WHERE f.student_id = $1 AND f.target = 'lesson' AND f.ref_id = lp.id::text)
        ORDER BY lp.lesson_date DESC LIMIT 3`, [studentId]);
    const support: Array<{ ref: string; date: string; topic: string | null; subject: number | null; subjectName: string | null }> = await this.db.query(
      `SELECT m.id::text AS ref, to_char(m.completed_at AT TIME ZONE ${TZ}, 'DD.MM') AS date, m.topic,
              coalesce(m.completed_by, m.support_teacher_id) AS subject, u.full_name AS "subjectName"
         FROM makeup_lessons m
         LEFT JOIN users u ON u.id = coalesce(m.completed_by, m.support_teacher_id)
        WHERE m.student_id = $1 AND m.status = 'done' AND m.completed_at >= now() - interval '3 days'
          AND NOT EXISTS (SELECT 1 FROM feedback_responses f WHERE f.student_id = $1 AND f.target = 'support' AND f.ref_id = m.id::text)
        ORDER BY m.completed_at DESC LIMIT 3`, [studentId]);
    const month = todayIso().slice(0, 7);
    const manager: Array<{ subject: number; subjectName: string }> = await this.db.query(
      `SELECT g.manager_user_id AS subject, u.full_name AS "subjectName"
         FROM school_students s
         JOIN school_groups sg ON sg.id = s.group_id
         JOIN groups g ON g.id = sg.admin_group_id
         JOIN users u ON u.id = g.manager_user_id AND u.is_active
        WHERE s.id = $1 AND s.is_active
          AND NOT EXISTS (SELECT 1 FROM feedback_responses f WHERE f.student_id = $1 AND f.target = 'manager' AND f.ref_id = $2)
        LIMIT 1`, [studentId, month]);
    const accountant: Array<{ subject: number; subjectName: string }> = await this.db.query(
      `SELECT g.accountant_user_id AS subject, u.full_name AS "subjectName"
         FROM school_students s
         JOIN school_groups sg ON sg.id = s.group_id
         JOIN groups g ON g.id = sg.admin_group_id
         JOIN users u ON u.id = g.accountant_user_id AND u.is_active
        WHERE s.id = $1 AND s.is_active
          AND NOT EXISTS (SELECT 1 FROM feedback_responses f WHERE f.student_id = $1 AND f.target = 'accountant' AND f.ref_id = $2)
        LIMIT 1`, [studentId, month]);
    return [
      ...lessons.map((l) => ({ target: 'lesson' as const, refId: l.ref, title: `${l.date} dars${l.topic ? `: ${l.topic}` : ''} · ${l.groupName}`, subjectName: l.subjectName, subjectUserId: l.subject })),
      ...support.map((m) => ({ target: 'support' as const, refId: m.ref, title: `${m.date} support${m.topic ? `: ${m.topic}` : ''}`, subjectName: m.subjectName, subjectUserId: m.subject })),
      ...manager.map((m) => ({ target: 'manager' as const, refId: month, title: 'Menejeringiz haqida (oyiga bir marta)', subjectName: m.subjectName, subjectUserId: m.subject })),
      ...accountant.map((m) => ({ target: 'accountant' as const, refId: month, title: 'Moliyaçingiz haqida (oyiga bir marta)', subjectName: m.subjectName, subjectUserId: m.subject })),
    ];
  }

  private async activeQuestions(): Promise<Array<{ id: number; target: FeedbackTarget; text: string }>> {
    return this.db.query(`SELECT id, target, text FROM feedback_questions WHERE is_active ORDER BY position, id`);
  }

  async pendingFor(studentId: number) {
    const [items, questions, s] = await Promise.all([this.pendingItems(studentId), this.activeQuestions(), this.settings()]);
    return {
      coin: s.coinPerSurvey,
      items: items
        .map((i) => ({ target: i.target, refId: i.refId, title: i.title, subjectName: i.subjectName,
          questions: questions.filter((q) => q.target === i.target).map((q) => ({ id: q.id, text: q.text })) }))
        .filter((i) => i.questions.length > 0),
    };
  }

  async submit(studentId: number, body: { target?: string; refId?: string; answers?: unknown }) {
    const target = body.target as FeedbackTarget;
    if (!TARGETS.includes(target) || typeof body.refId !== 'string') throw new BadRequestException('Notögri sörovnoma');
    const item = (await this.pendingItems(studentId)).find((i) => i.target === target && i.refId === body.refId);
    if (!item) throw new NotFoundException('Bu sörovnoma topilmadi yoki allaqaçon töldirilgan');
    const ids = (await this.activeQuestions()).filter((q) => q.target === target).map((q) => q.id);
    let answers: Record<number, string>;
    try { answers = validateAnswers(ids, body.answers); } catch (e) { throw new BadRequestException((e as Error).message); }
    const { coinPerSurvey } = await this.settings();
    return this.db.transaction(async (m) => {
      const [row] = await m.query(
        `INSERT INTO feedback_responses (student_id, target, ref_id, subject_user_id, answers) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (student_id, target, ref_id) DO NOTHING RETURNING id`,
        [studentId, target, item.refId, item.subjectUserId, JSON.stringify(answers)]);
      if (!row) return { saved: false, coinsAwarded: 0 };
      if (coinPerSurvey > 0) {
        await m.query(
          `INSERT INTO coin_transactions (student_id, amount, reason, source_key) VALUES ($1, $2, 'sörovnoma', $3) ON CONFLICT DO NOTHING`,
          [studentId, coinPerSurvey, `feedback:${target}:${item.refId}:${studentId}`]);
      }
      return { saved: true, coinsAwarded: coinPerSurvey };
    });
  }

  /** O'quvchi fikr yoza oladigan xodimlar: guruhining o'qituvchisi, menejeri va moliyachisi. */
  async commentPeople(studentId: number): Promise<Array<{ userId: number; name: string; target: FeedbackTarget; role: string }>> {
    return this.db.query(
      `SELECT "userId", name, target, role FROM (
       SELECT DISTINCT ON (p.user_id) p.user_id AS "userId", u.full_name AS name, p.target, p.role, p.ord
         FROM school_students s
         JOIN school_groups sg ON sg.id = s.group_id
         LEFT JOIN teachers t ON t.id = sg.teacher_id
         LEFT JOIN groups g ON g.id = sg.admin_group_id
         CROSS JOIN LATERAL (VALUES (t.user_id, 'lesson', 'O''qituvçi', 1), (g.manager_user_id, 'manager', 'Menejer', 2), (g.accountant_user_id, 'accountant', 'Moliyaçi', 3)) AS p(user_id, target, role, ord)
         JOIN users u ON u.id = p.user_id AND u.is_active
        WHERE s.id = $1 AND s.is_active
        ORDER BY p.user_id, p.ord) x ORDER BY ord, name`, [studentId]);
  }

  /** O'quvchi xohlagan payt yozadigan fikr yoki shikoyat: coin berilmaydi, xodim kartasida (HR, Yoshulli) ko'rinadi. */
  async freeComment(studentId: number, body: { subjectUserId?: unknown; text?: unknown }) {
    const text = cleanComment(body.text);
    if (!text) throw new BadRequestException('Fikringizni yozing');
    const person = (await this.commentPeople(studentId)).find((p) => p.userId === Number(body.subjectUserId));
    if (!person) throw new BadRequestException('Kim haqida yozayotganingizni tanlang');
    const [{ today }] = await this.db.query(
      `SELECT count(*)::int AS today FROM feedback_responses
        WHERE student_id = $1 AND ref_id LIKE 'free:%' AND (created_at AT TIME ZONE ${TZ})::date = ${TODAY_SQL}`, [studentId]);
    if (today >= FREE_COMMENTS_PER_DAY) throw new BadRequestException(`Bir kunda ${FREE_COMMENTS_PER_DAY} tadan köp fikr yozib bölmaydi. Ertaga yana yozing.`);
    await this.db.query(
      `INSERT INTO feedback_responses (student_id, target, ref_id, subject_user_id, answers, comment) VALUES ($1, $2, $3, $4, '{}', $5)`,
      [studentId, person.target, freeCommentRef(new Date(), randomUUID().slice(0, 8)), person.userId, text]);
    return { ok: true };
  }

  // ---------- Haftalik so'rovnoma ----------
  /** Joriy hafta qatorlarini yaratadi (takror ishlasa ham bir xil). Faol bo'lmagan o'quvchining to'ldirilmagan qatori o'chadi. */
  async ensureWeek(week = weekStart(todayIso())) {
    const end = addDays(week, 7);
    await this.db.query(
      `INSERT INTO weekly_reviews (week_start, reviewer_user_id, student_id, role)
       SELECT $1::date, t.user_id, s.id, 'teacher'
         FROM school_students s
         JOIN school_groups sg ON sg.id = s.group_id
         JOIN teachers t ON t.id = sg.teacher_id
         JOIN users u ON u.id = t.user_id AND u.is_active AND u.role = 'teacher'
        WHERE s.is_active
          AND (sg.admin_group_id IS NULL OR EXISTS (SELECT 1 FROM groups g WHERE g.id = sg.admin_group_id AND g.is_active AND g.ended_at IS NULL))
       ON CONFLICT (week_start, reviewer_user_id, student_id) DO NOTHING`, [week]);
    await this.db.query(
      `INSERT INTO weekly_reviews (week_start, reviewer_user_id, student_id, role)
       SELECT DISTINCT $1::date, coalesce(m.completed_by, m.support_teacher_id), m.student_id, 'support'
         FROM makeup_lessons m
         JOIN users u ON u.id = coalesce(m.completed_by, m.support_teacher_id) AND u.is_active AND u.role = 'support_teacher'
        WHERE m.status = 'done' AND m.completed_at >= ($1::date)::timestamp AT TIME ZONE ${TZ}
          AND m.completed_at < ($2::date)::timestamp AT TIME ZONE ${TZ}
       ON CONFLICT (week_start, reviewer_user_id, student_id) DO NOTHING`, [week, end]);
    await this.db.query(
      `DELETE FROM weekly_reviews w USING school_students s
        WHERE w.student_id = s.id AND w.week_start = $1 AND w.submitted_at IS NULL AND NOT s.is_active`, [week]);
  }

  async myWeek(userId: number) {
    const today = todayIso();
    const week = weekStart(today);
    const weeks = editableWeeks(today);
    const rows = await this.db.query(
      `SELECT w.id, w.role, w.week_start::text AS "weekStart", w.student_id AS "studentId", s.full_name AS "studentName", sg.name AS "groupName",
              w.behaviour, w.homework, w.understanding, w.memorization, w.note, w.submitted_at AS "submittedAt"
         FROM weekly_reviews w JOIN school_students s ON s.id = w.student_id LEFT JOIN school_groups sg ON sg.id = s.group_id
        WHERE w.reviewer_user_id = $1 AND w.week_start = ANY($2::date[])
          AND (w.week_start = $3 OR w.submitted_at IS NULL)
        ORDER BY w.week_start DESC, sg.name NULLS LAST, s.full_name`, [userId, weeks, week]);
    // Shu oyga tegishli (hafta tugagan oy bo'yicha) va imtiyozi tugagan haftalarda to'ldirilmaganlar.
    const [{ missed }] = await this.db.query(
      `SELECT count(*)::int AS missed FROM weekly_reviews WHERE reviewer_user_id = $1 AND submitted_at IS NULL
          AND to_char(week_start + 6, 'YYYY-MM') = $2 AND week_start + 9 <= $3::date`, [userId, today.slice(0, 7), today]);
    return { weekStart: week, weekEnd: addDays(week, 6), graceWeek: weeks[1] ?? null, rows, missedThisMonth: missed };
  }

  async saveReview(userId: number, id: number, body: Partial<Record<ScoreKey, unknown>> & { note?: unknown }) {
    const scores = SCORE_KEYS.map((k) => Number(body[k]));
    if (scores.some((v) => !Number.isInteger(v) || v < 1 || v > 5)) throw new BadRequestException('Hamma bahoni 1 dan 5 gaça qöying');
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 500) : null;
    const [row] = updatedRows<{ id: number }>(await this.db.query(
      `UPDATE weekly_reviews SET behaviour = $3, homework = $4, understanding = $5, memorization = $6, note = $7, submitted_at = now()
        WHERE id = $1 AND reviewer_user_id = $2 AND week_start = ANY($8::date[]) RETURNING id`,
      [id, userId, ...scores, note || null, editableWeeks(todayIso())]));
    if (!row) throw new NotFoundException('Sörovnoma topilmadi yoki hafta tugagan');
    return { saved: true };
  }

  /** O'tgan hafta: har xodim uchun bitta AI so'rovi, past baholi o'quvchilarga "Vazifalar"da topshiriq. */
  async aiTasks(week: string | null = aiWeek(todayIso())) {
    if (!week) return { reviewers: 0, created: 0 };
    const reviewers: Array<{ id: number }> = await this.db.query(
      `SELECT DISTINCT w.reviewer_user_id AS id FROM weekly_reviews w
        WHERE w.week_start = $1 AND w.submitted_at IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM weekly_review_ai a WHERE a.week_start = $1 AND a.reviewer_user_id = w.reviewer_user_id)`, [week]);
    let created = 0;
    for (const r of reviewers) created += await this.aiTasksFor(week, r.id);
    return { reviewers: reviewers.length, created };
  }

  private async aiTasksFor(week: string, reviewerId: number): Promise<number> {
    const rows: Array<{ studentId: number; name: string; note: string | null } & Record<ScoreKey, number | null>> = await this.db.query(
      `SELECT w.student_id AS "studentId", s.full_name AS name, w.behaviour, w.homework, w.understanding, w.memorization, w.note
         FROM weekly_reviews w JOIN school_students s ON s.id = w.student_id
        WHERE w.week_start = $1 AND w.reviewer_user_id = $2 AND w.submitted_at IS NOT NULL ORDER BY s.full_name`, [week, reviewerId]);
    const low = rows.map((r) => ({ ...r, low: lowScores(r) })).filter((r) => r.low.length > 0).slice(0, 10);
    let tasks: Array<{ studentId: number; title: string; description: string }> = [];
    let source = 'rule';
    if (low.length) {
      try {
        const text = await this.ai.chat({
          system: "Sen o'quv markazi metodistisan. O'qituvchining haftalik so'rovnomasidan har past baholi o'quvchi uchun bitta aniq, bajariladigan topshiriq yoz. O'zbek tilida, lotin yozuvida. Faqat JSON: {\"tasks\":[{\"studentId\":number,\"title\":string,\"description\":string}]}.",
          // Ism tashqi xizmatga yuborilmaydi: faqat raqam, baholar va izoh; ism sarlavhaga shu yerda qo'shiladi.
          user: JSON.stringify(low.map((r) => ({ studentId: r.studentId, behaviour: r.behaviour, homework: r.homework, understanding: r.understanding, memorization: r.memorization, note: r.note }))),
          maxTokens: 1200, timeoutMs: 30_000, attempts: 1,
          accept: (c) => parseAiTasks(c, low.map((r) => r.studentId)) !== null,
        });
        const parsed = parseAiTasks(text, low.map((r) => r.studentId));
        if (parsed && parsed.length) {
          const names = new Map(low.map((r) => [r.studentId, r.name]));
          tasks = parsed.map((t) => ({ ...t, title: `${names.get(t.studentId) ?? ''}: ${t.title}`.slice(0, 150) }));
          source = 'ai';
        }
      } catch (e) { this.logger.warn(`AI topshiriq (${reviewerId}): ${(e as Error).message}`); }
      // AI hamma o'quvchini qamramagan bo'lsa, qolganlariga oddiy topshiriq.
      const covered = new Set(tasks.map((t) => t.studentId));
      tasks = [...tasks, ...low.filter((r) => !covered.has(r.studentId)).map((r) => ({ studentId: r.studentId, ...fallbackTask(r.name, r.low) }))];
    }
    const due = addDays(week, 13);
    return this.db.transaction(async (m) => {
      const [mark] = await m.query(
        `INSERT INTO weekly_review_ai (week_start, reviewer_user_id, tasks, source) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING week_start`,
        [week, reviewerId, tasks.length, source]);
      if (!mark) return 0;
      for (const t of tasks) {
        await m.query(`INSERT INTO tasks (title, description, assignee_id, created_by, due_date) VALUES ($1, $2, $3, NULL, $4)`, [t.title, t.description, reviewerId, due]);
      }
      return tasks.length;
    });
  }

  async sweep() {
    const today = todayIso();
    // Imtiyoz ichida o'tgan hafta ham yangilanadi: yakshanba kechqurun tugagan support mashg'uloti qatori shu yerda paydo bo'ladi.
    for (const week of editableWeeks(today)) await this.ensureWeek(week);
    await this.aiTasks();
    await this.remind(today);
  }

  /** Shanba va yakshanba: joriy haftada to'ldirilmagan so'rovnomasi bor xodimga bir marta eslatma. */
  async remind(today = todayIso()) {
    const dow = new Date(`${today}T00:00:00Z`).getUTCDay();
    if (dow !== 6 && dow !== 0) return 0;
    const week = weekStart(today);
    const rows: Array<{ id: number }> = await this.db.query(
      `INSERT INTO user_notifications (user_id, kind, title, body)
       SELECT w.reviewer_user_id, 'weekly_review', 'Haftalik sörovnoma', count(*) || ' ta öquvçi uçun haftalik sörovnoma töldirilmagan. Seşanba oxirigaça töldiring, aks holda jarima.'
         FROM weekly_reviews w
        WHERE w.week_start = $1 AND w.submitted_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM user_notifications n WHERE n.user_id = w.reviewer_user_id AND n.kind = 'weekly_review'
                            AND n.created_at >= ($1::date)::timestamp AT TIME ZONE ${TZ})
        GROUP BY w.reviewer_user_id
       RETURNING id`, [week]);
    return rows.length;
  }

  // ---------- Hisobot ----------
  /** Xodim kartasi: o'quvchilar shu xodim haqida bergan javoblari, har savol bo'yicha "Ha" / "Yo'q" soni. */
  async ratingsFor(userId: number, days = 90) {
    const rows: Array<{ target: FeedbackTarget; questionId: number; text: string; yes: number; no: number }> = await this.db.query(
      `SELECT f.target, q.id AS "questionId", q.text,
              count(*) FILTER (WHERE a.value #>> '{}' = 'yes')::int AS yes,
              count(*) FILTER (WHERE a.value #>> '{}' = 'no')::int AS no
         FROM feedback_responses f
         CROSS JOIN LATERAL jsonb_each(f.answers) a
         JOIN feedback_questions q ON q.id = a.key::int
        WHERE f.subject_user_id = $1 AND f.created_at >= now() - make_interval(days => $2)
        GROUP BY f.target, q.id, q.text ORDER BY f.target, q.id`, [userId, days]);
    const [{ responses }] = await this.db.query(
      `SELECT count(*)::int AS responses FROM feedback_responses
        WHERE subject_user_id = $1 AND ref_id NOT LIKE 'free:%' AND created_at >= now() - make_interval(days => $2)`, [userId, days]);
    // Shikoyatlar o'quvchi nomisiz ko'rsatiladi: o'quvchi xodimdan qo'rqmasdan yozishi uchun.
    const comments: Array<{ target: FeedbackTarget; text: string; createdAt: string }> = await this.db.query(
      `SELECT target, comment AS text, created_at AS "createdAt" FROM feedback_responses
        WHERE subject_user_id = $1 AND comment IS NOT NULL AND created_at >= now() - make_interval(days => $2)
        ORDER BY created_at DESC LIMIT 200`, [userId, days]);
    return { days, responses, questions: rows, comments };
  }
}
