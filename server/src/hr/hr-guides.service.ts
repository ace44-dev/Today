import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { UploadsService } from '../uploads/uploads.service.js';
import type { GuideDto, LessonDto, ScheduleExamDto } from './dto/guide.dto.js';
import { tashkentClock } from './hr-attendance-logic.js';
import {
  EXAM_MAX, QUIZ_MAX, cleanFiles, cleanQuestions, daysLeftText, gradeAnswers, lessonDone, pickExamItems, publicQuestions,
  shouldAnnounce, unlockedFlags, type LessonFile, type QuizQuestion,
} from './hr-course-logic.js';
import { isAllowedVideoUrl } from './hr-guide-logic.js';
import { HrNotifyService } from './hr-notify.service.js';

/** Xodim kursni ko'ra oladimi (kurs `g`, xodim `e`). */
const ELIGIBLE = `e.status <> 'dismissed'
  AND (g.audience = 'all' OR (g.audience = 'probation' AND e.status = 'probation') OR (g.audience = 'active' AND e.status IN ('active', 'leave')))
  AND (g.department_id IS NULL OR g.department_id = e.department_id)
  AND (g.position_id IS NULL OR g.position_id = e.position_id)`;

/** Darsi tugagan: video bo'lsa ko'rilgan, test bo'lsa ishlangan (`l` dars, `p` progress). */
const LESSON_DONE = `(p.watched_at IS NOT NULL AND (jsonb_array_length(l.quiz) = 0 OR COALESCE(p.quiz_attempts, 0) > 0))`;

const COURSE_COLUMNS = `
  g.id, g.title, g.description, g.cover_url AS "coverUrl", g.kind, g.audience,
  g.department_id AS "departmentId", d.name AS "departmentName", g.position_id AS "positionId", ps.name AS "positionName",
  g.is_published AS "published", g.sort, g.pass_percent AS "passPercent", g.exam_question_count AS "examQuestionCount",
  g.exam_duration_min AS "examDurationMin", jsonb_array_length(g.exam_questions)::int AS "examQuestionTotal", g.updated_at AS "updatedAt",
  (SELECT count(*)::int FROM hr_guide_lessons l WHERE l.guide_id = g.id) AS "lessonCount"`;

const COURSE_FROM = `
  FROM hr_guides g
  LEFT JOIN hr_departments d ON d.id = g.department_id
  LEFT JOIN hr_positions ps ON ps.id = g.position_id`;

const isOwnUpload = (url: string | null | undefined): url is string => Boolean(url && url.startsWith('/uploads/'));
const FULL_NAME = `concat_ws(' ', e.last_name, e.first_name)`;

type LessonRow = { id: number; sort: number; title: string; description: string | null; videoUrl: string | null; files: LessonFile[]; quiz: QuizQuestion[] };

/**
 * Yo'riqnoma onlayn kurs ko'rinishida: HR kurs va darslarni tuzadi (video, tavsif, PDF/rasm, dars testi).
 * Ommaviy kursni xodim xohlagan payt o'qiydi; asosiy kursda HR yakuniy imtihon kunini belgilaydi, e'lon oldindan boradi,
 * imtihon o'sha kuni bir urinish bilan topshiriladi. O'tolmagan yoki topshirmagan — jarima (summani superadmin qo'yadi).
 */
@Injectable()
export class HrGuidesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(HrGuidesService.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly dataSource: DataSource, private readonly uploads: UploadsService, private readonly notify: HrNotifyService) {}

  onModuleInit() {
    if (process.env.VITEST) return;
    this.timer = setInterval(() => void this.tick().catch((error) => this.logger.warn(`Kurs imtihoni e'loni: ${String(error)}`)), 15 * 60_000);
    this.timer.unref();
    setTimeout(() => void this.tick().catch(() => undefined), 30_000).unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private today() {
    return tashkentClock(new Date());
  }

  // ---------- HR: kurslar ----------

  list() {
    return this.dataSource.query(
      `SELECT ${COURSE_COLUMNS},
              (SELECT count(*)::int FROM employees e WHERE ${ELIGIBLE}) AS "learners",
              (SELECT min(x.exam_date)::text FROM hr_guide_exams x WHERE x.guide_id = g.id AND x.status = 'scheduled' AND x.exam_date >= $1::date) AS "nextExam"
         ${COURSE_FROM} ORDER BY g.sort, g.id DESC`,
      [this.today().date],
    );
  }

  async get(id: number) {
    const [row] = await this.dataSource.query(`SELECT ${COURSE_COLUMNS}, g.exam_questions AS "examQuestions" ${COURSE_FROM} WHERE g.id = $1`, [id]);
    if (!row) throw new NotFoundException('Kurs topilmadi');
    row.lessons = await this.lessonRows(id);
    return row;
  }

  private lessonRows(guideId: number): Promise<LessonRow[]> {
    return this.dataSource.query(
      `SELECT id, sort, title, description, video_url AS "videoUrl", files, quiz
         FROM hr_guide_lessons WHERE guide_id = $1 ORDER BY sort, id`,
      [guideId],
    );
  }

  async create(dto: GuideDto, userId: number) {
    const v = await this.validateCourse(dto, null);
    const [row] = await this.dataSource.query(
      `INSERT INTO hr_guides (title, description, cover_url, kind, audience, department_id, position_id, is_published, sort,
                              pass_percent, exam_question_count, exam_duration_min, exam_questions, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14) RETURNING id`,
      [...v, userId],
    );
    return this.get(row.id);
  }

  async update(id: number, dto: GuideDto) {
    const before = await this.get(id);
    const v = await this.validateCourse(dto, id);
    await this.dataSource.query(
      `UPDATE hr_guides SET title = $2, description = $3, cover_url = $4, kind = $5, audience = $6, department_id = $7, position_id = $8,
              is_published = $9, sort = $10, pass_percent = $11, exam_question_count = $12, exam_duration_min = $13, exam_questions = $14::jsonb,
              updated_at = now()
        WHERE id = $1`,
      [id, ...v],
    );
    if (isOwnUpload(before.coverUrl) && before.coverUrl !== v[2]) await this.uploads.remove(before.coverUrl);
    return this.get(id);
  }

  async remove(id: number) {
    const before = await this.get(id);
    await this.dataSource.query(`DELETE FROM hr_guides WHERE id = $1`, [id]);
    const urls = [before.coverUrl, ...before.lessons.flatMap((l: LessonRow) => [l.videoUrl, ...l.files.map((f) => f.url)])];
    for (const url of urls) if (isOwnUpload(url)) await this.uploads.remove(url);
    return { ok: true };
  }

  private async validateCourse(dto: GuideDto, id: number | null): Promise<unknown[]> {
    const coverUrl = dto.coverUrl?.trim() || null;
    if (coverUrl && !/^\/uploads\/[A-Za-z0-9._-]+\.(png|jpe?g|webp)$/i.test(coverUrl)) throw new BadRequestException('Muqova faqat yuklangan rasm bölsin.');
    const departmentId = dto.departmentId ?? null;
    const positionId = dto.positionId ?? null;
    if (departmentId) {
      const [found] = await this.dataSource.query(`SELECT 1 FROM hr_departments WHERE id = $1`, [departmentId]);
      if (!found) throw new BadRequestException('Bölim topilmadi');
    }
    if (positionId) {
      const [found] = await this.dataSource.query(`SELECT department_id AS "departmentId" FROM hr_positions WHERE id = $1`, [positionId]);
      if (!found) throw new BadRequestException('Lavozim topilmadi');
      if (departmentId && found.departmentId !== departmentId) throw new BadRequestException('Lavozim tanlangan bölimga tegişli emas');
    }
    let examQuestions: QuizQuestion[];
    try {
      examQuestions = cleanQuestions(dto.examQuestions ?? [], EXAM_MAX);
    } catch (error) {
      throw new BadRequestException(`Yakuniy imtihon: ${(error as Error).message}`);
    }
    const main = dto.kind === 'main';
    if (main && dto.published) {
      if (!dto.passPercent) throw new BadRequestException('Asosiy kursga ötiş foizini yozing.');
      if (examQuestions.length === 0) throw new BadRequestException('Asosiy kursga yakuniy imtihon savollarini qöşing.');
      const lessons = id ? (await this.dataSource.query(`SELECT count(*)::int AS n FROM hr_guide_lessons WHERE guide_id = $1`, [id]))[0].n : 0;
      if (!lessons) throw new BadRequestException('Nashr qiliş uçun avval kamida bitta dars qöşing.');
    } else if (dto.published && id) {
      const [{ n }] = await this.dataSource.query(`SELECT count(*)::int AS n FROM hr_guide_lessons WHERE guide_id = $1`, [id]);
      if (!n) throw new BadRequestException('Nashr qiliş uçun avval kamida bitta dars qöşing.');
    } else if (dto.published) {
      throw new BadRequestException('Nashr qiliş uçun avval kamida bitta dars qöşing.');
    }
    return [
      dto.title.trim(), dto.description?.trim() || null, coverUrl, dto.kind, dto.audience, departmentId, positionId, dto.published, dto.sort ?? 0,
      main ? dto.passPercent ?? null : null, main ? dto.examQuestionCount ?? null : null, main ? dto.examDurationMin ?? null : null,
      JSON.stringify(main ? examQuestions : []),
    ];
  }

  // ---------- HR: darslar ----------

  async addLesson(guideId: number, dto: LessonDto) {
    await this.get(guideId);
    const v = this.validateLesson(dto);
    const [{ next }] = await this.dataSource.query(`SELECT COALESCE(max(sort), -1) + 1 AS next FROM hr_guide_lessons WHERE guide_id = $1`, [guideId]);
    await this.dataSource.query(
      `INSERT INTO hr_guide_lessons (guide_id, sort, title, description, video_url, files, quiz) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb)`,
      [guideId, next, ...v],
    );
    await this.touch(guideId);
    return this.get(guideId);
  }

  async updateLesson(lessonId: number, dto: LessonDto) {
    const before = await this.lesson(lessonId);
    const v = this.validateLesson(dto);
    await this.dataSource.query(
      `UPDATE hr_guide_lessons SET title = $2, description = $3, video_url = $4, files = $5::jsonb, quiz = $6::jsonb, updated_at = now() WHERE id = $1`,
      [lessonId, ...v],
    );
    const keep = new Set<string>([v[2] as string, ...(JSON.parse(v[3] as string) as LessonFile[]).map((f) => f.url)].filter(Boolean));
    for (const url of [before.videoUrl, ...before.files.map((f) => f.url)]) if (isOwnUpload(url) && !keep.has(url)) await this.uploads.remove(url);
    await this.touch(before.guideId);
    return this.get(before.guideId);
  }

  async removeLesson(lessonId: number) {
    const before = await this.lesson(lessonId);
    await this.dataSource.query(`DELETE FROM hr_guide_lessons WHERE id = $1`, [lessonId]);
    for (const url of [before.videoUrl, ...before.files.map((f) => f.url)]) if (isOwnUpload(url)) await this.uploads.remove(url);
    await this.touch(before.guideId);
    return this.get(before.guideId);
  }

  async orderLessons(guideId: number, ids: number[]) {
    await this.get(guideId);
    await this.dataSource.transaction(async (manager) => {
      for (const [index, id] of ids.entries()) {
        await manager.query(`UPDATE hr_guide_lessons SET sort = $3 WHERE id = $1 AND guide_id = $2`, [id, guideId, index]);
      }
    });
    return this.get(guideId);
  }

  private async lesson(lessonId: number): Promise<LessonRow & { guideId: number }> {
    const [row] = await this.dataSource.query(
      `SELECT id, guide_id AS "guideId", sort, title, description, video_url AS "videoUrl", files, quiz FROM hr_guide_lessons WHERE id = $1`, [lessonId]);
    if (!row) throw new NotFoundException('Dars topilmadi');
    return row;
  }

  private touch(guideId: number) {
    return this.dataSource.query(`UPDATE hr_guides SET updated_at = now() WHERE id = $1`, [guideId]);
  }

  private validateLesson(dto: LessonDto): unknown[] {
    const videoUrl = dto.videoUrl?.trim() || null;
    if (videoUrl && !isAllowedVideoUrl(videoUrl)) throw new BadRequestException('Video havolasi https:// bilan boşlansin (masalan YouTube) yoki faylni yuklang.');
    let files: LessonFile[];
    let quiz: QuizQuestion[];
    try {
      files = cleanFiles(dto.files ?? []);
      quiz = cleanQuestions(dto.quiz ?? [], QUIZ_MAX);
    } catch (error) {
      throw new BadRequestException((error as Error).message);
    }
    const description = dto.description?.trim() || null;
    if (!videoUrl && !description && files.length === 0 && quiz.length === 0) throw new BadRequestException('Video, tavsif, fayl yoki testdan kamida bittasini qöşing.');
    return [dto.title.trim(), description, videoUrl, JSON.stringify(files), JSON.stringify(quiz)];
  }

  // ---------- HR: kim qancha o'tgan va imtihonlar ----------

  async progress(guideId: number) {
    await this.get(guideId);
    return this.dataSource.query(
      `SELECT e.id, ${FULL_NAME} AS "fullName", e.status, f.name AS "filialName", ps.name AS "positionName",
              (SELECT count(*)::int FROM hr_guide_lessons l LEFT JOIN hr_guide_progress p ON p.lesson_id = l.id AND p.employee_id = e.id
                WHERE l.guide_id = g.id AND ${LESSON_DONE}) AS "done",
              (SELECT round(avg(p.quiz_best))::int FROM hr_guide_lessons l JOIN hr_guide_progress p ON p.lesson_id = l.id AND p.employee_id = e.id
                WHERE l.guide_id = g.id AND p.quiz_best IS NOT NULL) AS "quizAvg",
              (SELECT max(p.updated_at) FROM hr_guide_lessons l JOIN hr_guide_progress p ON p.lesson_id = l.id AND p.employee_id = e.id
                WHERE l.guide_id = g.id) AS "lastActivity"
         FROM hr_guides g JOIN employees e ON ${ELIGIBLE}
         LEFT JOIN filials f ON f.id = e.filial_id LEFT JOIN hr_positions ps ON ps.id = e.position_id
        WHERE g.id = $1
        ORDER BY "done" DESC, "fullName"`,
      [guideId],
    );
  }

  async exams(guideId: number) {
    await this.get(guideId);
    return this.dataSource.query(
      `SELECT x.id, x.exam_date::text AS "examDate", x.notify_days AS "notifyDays", x.note, x.status, x.announced_at AS "announcedAt",
              count(t.*)::int AS "takers", count(t.*) FILTER (WHERE t.status = 'done')::int AS "done",
              count(t.*) FILTER (WHERE t.passed)::int AS "passed", count(t.*) FILTER (WHERE t.status = 'missed')::int AS "missed"
         FROM hr_guide_exams x LEFT JOIN hr_guide_exam_takers t ON t.exam_id = x.id
        WHERE x.guide_id = $1 GROUP BY x.id ORDER BY x.exam_date DESC, x.id DESC`,
      [guideId],
    );
  }

  async examTakers(examId: number) {
    const [exam] = await this.dataSource.query(`SELECT id FROM hr_guide_exams WHERE id = $1`, [examId]);
    if (!exam) throw new NotFoundException('Imtihon topilmadi');
    return this.dataSource.query(
      `SELECT e.id, ${FULL_NAME} AS "fullName", f.name AS "filialName", t.status, t.percent, t.passed, t.finished_at AS "finishedAt"
         FROM hr_guide_exam_takers t JOIN employees e ON e.id = t.employee_id LEFT JOIN filials f ON f.id = e.filial_id
        WHERE t.exam_id = $1 ORDER BY t.status, "fullName"`,
      [examId],
    );
  }

  async scheduleExam(guideId: number, dto: ScheduleExamDto, userId: number) {
    const course = await this.get(guideId);
    if (course.kind !== 'main') throw new BadRequestException('Imtihon faqat asosiy kursga belgilanadi.');
    if (!course.published) throw new BadRequestException('Avval kursni nashr qiling.');
    if (!course.examQuestionTotal || !course.passPercent) throw new BadRequestException('Kursga yakuniy imtihon savollari va ötiş foizini yozing.');
    const today = this.today().date;
    if (dto.examDate < today) throw new BadRequestException('Imtihon kuni ötib ketgan sana bölmasin.');
    const eligible = (await this.dataSource.query(
      `SELECT e.id FROM hr_guides g JOIN employees e ON ${ELIGIBLE} WHERE g.id = $1`, [guideId],
    ) as { id: number }[]).map((r) => r.id);
    const wanted = dto.employeeIds?.length ? dto.employeeIds.filter((id) => eligible.includes(id)) : eligible;
    if (wanted.length === 0) throw new BadRequestException('Bu kursga tegişli xodim yöq.');
    const examId = await this.dataSource.transaction(async (manager) => {
      const [row] = await manager.query(
        `INSERT INTO hr_guide_exams (guide_id, exam_date, notify_days, note, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
        [guideId, dto.examDate, dto.notifyDays, dto.note?.trim() || null, userId],
      );
      await manager.query(
        `INSERT INTO hr_guide_exam_takers (exam_id, employee_id) SELECT $1, unnest($2::int[]) ON CONFLICT DO NOTHING`, [row.id, wanted],
      );
      return row.id as number;
    });
    await this.announce();
    return { id: examId, takers: wanted.length };
  }

  async cancelExam(examId: number) {
    const [exam] = await this.dataSource.query(
      `UPDATE hr_guide_exams x SET status = 'cancelled' FROM hr_guides g WHERE x.id = $1 AND g.id = x.guide_id AND x.status = 'scheduled'
       RETURNING x.exam_date::text AS "examDate", x.announced_at AS "announcedAt", g.title`, [examId]);
    if (!exam) throw new NotFoundException('Imtihon topilmadi yoki allaqachon bekor qilingan');
    if (exam.announcedAt) {
      const ids = (await this.dataSource.query(`SELECT employee_id AS id FROM hr_guide_exam_takers WHERE exam_id = $1`, [examId]) as { id: number }[]).map((r) => r.id);
      await this.notify.toEmployees(ids, `❌ <b>${esc(exam.title)}</b> kursi imtihoni (${exam.examDate}) bekor qilindi.`);
    }
    return { ok: true };
  }

  // ---------- E'lon, eslatma va o'tib ketgan imtihonlar ----------

  async tick() {
    await this.announce();
    await this.remind();
    await this.closePast();
  }

  private async announce() {
    const today = this.today().date;
    const rows = await this.dataSource.query(
      `SELECT x.id, x.exam_date::text AS "examDate", x.notify_days AS "notifyDays", x.note, g.title, g.exam_duration_min AS "durationMin"
         FROM hr_guide_exams x JOIN hr_guides g ON g.id = x.guide_id
        WHERE x.status = 'scheduled' AND x.announced_at IS NULL AND x.exam_date >= $1::date`, [today]);
    for (const exam of rows as { id: number; examDate: string; notifyDays: number; note: string | null; title: string; durationMin: number | null }[]) {
      if (!shouldAnnounce(exam.examDate, exam.notifyDays, today)) continue;
      const [claimed] = await this.dataSource.query(`UPDATE hr_guide_exams SET announced_at = now() WHERE id = $1 AND announced_at IS NULL RETURNING id`, [exam.id]);
      if (!claimed) continue;
      const ids = await this.takerIds(exam.id);
      await this.notify.toEmployees(ids,
        `📢 <b>Imtihon e'loni</b>\n«${esc(exam.title)}» kursi bo'yiça yakuniy imtihon <b>${exam.examDate}</b> kuni (${daysLeftText(exam.examDate, today)}).`
        + `${exam.durationMin ? `\nVaqt: ${exam.durationMin} daqiqa.` : ''}${exam.note ? `\n${esc(exam.note)}` : ''}`
        + `\nKursni oxirigaça örganib çiqing. Imtihon bir marta topşiriladi, ötolmasangiz jarima yoziladi.`);
    }
  }

  private async remind() {
    const clock = this.today();
    if (clock.minutes < 8 * 60) return;
    const rows = await this.dataSource.query(
      `SELECT x.id, g.title FROM hr_guide_exams x JOIN hr_guides g ON g.id = x.guide_id
        WHERE x.status = 'scheduled' AND x.exam_date = $1::date AND x.reminded_at IS NULL`, [clock.date]);
    for (const exam of rows as { id: number; title: string }[]) {
      const [claimed] = await this.dataSource.query(`UPDATE hr_guide_exams SET reminded_at = now(), announced_at = COALESCE(announced_at, now()) WHERE id = $1 AND reminded_at IS NULL RETURNING id`, [exam.id]);
      if (!claimed) continue;
      const ids = (await this.dataSource.query(
        `SELECT employee_id AS id FROM hr_guide_exam_takers WHERE exam_id = $1 AND status IN ('pending', 'started')`, [exam.id]) as { id: number }[]).map((r) => r.id);
      await this.notify.toEmployees(ids, `⏰ Bugun «${esc(exam.title)}» kursi imtihoni. Botdagi «Yo'riqnoma» bölimidan topşiring.`);
    }
  }

  /** Kuni o'tgan imtihon: topshirmaganlar «topshirmadi» (o'tolmagan hisoblanadi). */
  private async closePast() {
    const today = this.today().date;
    const rows = await this.dataSource.query(
      `UPDATE hr_guide_exams SET closed_at = now() WHERE status = 'scheduled' AND closed_at IS NULL AND exam_date < $1::date RETURNING id`, [today]);
    for (const { id } of rows as { id: number }[]) {
      await this.dataSource.query(
        `UPDATE hr_guide_exam_takers SET status = 'missed', passed = false, finished_at = now() WHERE exam_id = $1 AND status IN ('pending', 'started')`, [id]);
    }
  }

  private async takerIds(examId: number): Promise<number[]> {
    return (await this.dataSource.query(`SELECT employee_id AS id FROM hr_guide_exam_takers WHERE exam_id = $1`, [examId]) as { id: number }[]).map((r) => r.id);
  }

  // ---------- Xodim (Telegram Mini App) ----------

  /** Xodimga ko'rinadigan kurslar: necha darsi tugagani va eng yaqin imtihoni. */
  async forEmployee(employeeId: number) {
    const today = this.today().date;
    return this.dataSource.query(
      `SELECT g.id, g.title, g.description, g.cover_url AS "coverUrl", g.kind, g.updated_at AS "updatedAt",
              (SELECT count(*)::int FROM hr_guide_lessons l WHERE l.guide_id = g.id) AS "lessonCount",
              (SELECT count(*)::int FROM hr_guide_lessons l LEFT JOIN hr_guide_progress p ON p.lesson_id = l.id AND p.employee_id = e.id
                WHERE l.guide_id = g.id AND ${LESSON_DONE}) AS "done",
              (SELECT json_build_object('id', x.id, 'examDate', x.exam_date::text, 'status', t.status, 'percent', t.percent, 'passed', t.passed,
                                        'today', x.exam_date = $2::date)
                 FROM hr_guide_exam_takers t JOIN hr_guide_exams x ON x.id = t.exam_id
                WHERE t.employee_id = e.id AND x.guide_id = g.id AND x.status = 'scheduled'
                  AND (x.announced_at IS NOT NULL OR x.exam_date <= $2::date)
                ORDER BY (t.status IN ('pending', 'started')) DESC, x.exam_date DESC LIMIT 1) AS "exam"
         FROM employees e JOIN hr_guides g ON g.is_published AND ${ELIGIBLE}
        WHERE e.id = $1
        ORDER BY (g.kind = 'main') DESC, g.sort, g.id DESC`,
      [employeeId, today],
    );
  }

  private async visibleCourse(employeeId: number, guideId: number) {
    const [course] = await this.dataSource.query(
      `SELECT g.id, g.title, g.description, g.cover_url AS "coverUrl", g.kind, g.pass_percent AS "passPercent",
              g.exam_duration_min AS "durationMin"
         FROM employees e JOIN hr_guides g ON g.is_published AND ${ELIGIBLE} WHERE e.id = $1 AND g.id = $2`,
      [employeeId, guideId],
    );
    if (!course) throw new NotFoundException('Kurs topilmadi');
    return course;
  }

  /** Kurs ichi: darslar (ochiq/yopiq, tugagan), dars testlari javobsiz, xodimning imtihonlari. */
  async courseForEmployee(employeeId: number, guideId: number) {
    const course = await this.visibleCourse(employeeId, guideId);
    await this.dataSource.query(
      `INSERT INTO hr_guide_views (guide_id, employee_id) VALUES ($1, $2) ON CONFLICT (guide_id, employee_id) DO UPDATE SET last_viewed_at = now()`,
      [guideId, employeeId],
    );
    const lessons = await this.lessonsWithProgress(employeeId, guideId);
    const today = this.today().date;
    const exams = await this.dataSource.query(
      `SELECT x.id, x.exam_date::text AS "examDate", x.note, t.status, t.percent, t.passed, x.exam_date = $3::date AS "today"
         FROM hr_guide_exam_takers t JOIN hr_guide_exams x ON x.id = t.exam_id
        WHERE t.employee_id = $1 AND x.guide_id = $2 AND x.status = 'scheduled' AND (x.announced_at IS NOT NULL OR x.exam_date <= $3::date)
        ORDER BY x.exam_date DESC`,
      [employeeId, guideId, today],
    );
    return { ...course, lessons, exams };
  }

  private async lessonsWithProgress(employeeId: number, guideId: number) {
    const rows = await this.dataSource.query(
      `SELECT l.id, l.title, l.description, l.video_url AS "videoUrl", l.files, l.quiz,
              p.watched_at IS NOT NULL AS "watched", p.quiz_percent AS "quizPercent", p.quiz_best AS "quizBest",
              COALESCE(p.quiz_attempts, 0) AS "quizAttempts"
         FROM hr_guide_lessons l LEFT JOIN hr_guide_progress p ON p.lesson_id = l.id AND p.employee_id = $1
        WHERE l.guide_id = $2 ORDER BY l.sort, l.id`,
      [employeeId, guideId],
    ) as (LessonRow & { watched: boolean; quizPercent: number | null; quizBest: number | null; quizAttempts: number })[];
    const done = rows.map((r) => lessonDone({ hasVideo: !!r.videoUrl, quizCount: r.quiz.length }, { watched: r.watched, quizAttempts: r.quizAttempts }));
    const unlocked = unlockedFlags(done);
    return rows.map((r, i) => ({
      id: r.id, title: r.title, description: r.description, videoUrl: r.videoUrl, files: r.files,
      quiz: unlocked[i] ? publicQuestions(r.quiz) : [], quizCount: r.quiz.length,
      watched: r.watched, quizPercent: r.quizPercent, quizBest: r.quizBest, quizAttempts: r.quizAttempts,
      done: done[i], unlocked: unlocked[i],
    }));
  }

  private async openLesson(employeeId: number, lessonId: number) {
    const lesson = await this.lesson(lessonId);
    await this.visibleCourse(employeeId, lesson.guideId);
    const list = await this.lessonsWithProgress(employeeId, lesson.guideId);
    const mine = list.find((l) => l.id === lessonId);
    if (!mine?.unlocked) throw new BadRequestException('Avval oldingi darsni tugating.');
    return { lesson, mine };
  }

  async markWatched(employeeId: number, lessonId: number) {
    await this.openLesson(employeeId, lessonId);
    await this.dataSource.query(
      `INSERT INTO hr_guide_progress (lesson_id, employee_id, watched_at) VALUES ($1, $2, now())
       ON CONFLICT (lesson_id, employee_id) DO UPDATE SET watched_at = COALESCE(hr_guide_progress.watched_at, now()), updated_at = now()`,
      [lessonId, employeeId],
    );
    return { ok: true };
  }

  /** Dars testi (mashq): qayta ishlanadi, eng yaxshi natija saqlanadi. */
  async submitQuiz(employeeId: number, lessonId: number, answers: number[]) {
    const { lesson, mine } = await this.openLesson(employeeId, lessonId);
    if (lesson.quiz.length === 0) throw new BadRequestException('Bu darsda test yöq.');
    if (lesson.videoUrl && !mine.watched) throw new BadRequestException('Avval videoni oxirigaça köring.');
    const result = gradeAnswers(lesson.quiz, answers);
    await this.dataSource.query(
      `INSERT INTO hr_guide_progress (lesson_id, employee_id, quiz_percent, quiz_best, quiz_attempts) VALUES ($1, $2, $3, $3, 1)
       ON CONFLICT (lesson_id, employee_id) DO UPDATE SET quiz_percent = $3, quiz_best = GREATEST(COALESCE(hr_guide_progress.quiz_best, 0), $3),
         quiz_attempts = hr_guide_progress.quiz_attempts + 1, updated_at = now()`,
      [lessonId, employeeId, result.percent],
    );
    return { ...result, answers: lesson.quiz.map((q) => q.correct) };
  }

  private async taker(manager: EntityManager | DataSource, employeeId: number, examId: number) {
    const [row] = await manager.query(
      `SELECT t.status, t.items, t.started_at AS "startedAt", x.exam_date::text AS "examDate", x.status AS "examStatus", x.guide_id AS "guideId",
              g.title, g.exam_questions AS "questions", g.exam_question_count AS "count", g.exam_duration_min AS "durationMin", g.pass_percent AS "passPercent"
         FROM hr_guide_exam_takers t JOIN hr_guide_exams x ON x.id = t.exam_id JOIN hr_guides g ON g.id = x.guide_id
        WHERE t.exam_id = $1 AND t.employee_id = $2 FOR UPDATE OF t`,
      [examId, employeeId],
    );
    if (!row || row.examStatus !== 'scheduled') throw new NotFoundException('Imtihon topilmadi');
    return row as {
      status: string; items: QuizQuestion[] | null; startedAt: string | null; examDate: string; guideId: number; title: string;
      questions: QuizQuestion[]; count: number | null; durationMin: number | null; passPercent: number;
    };
  }

  /** Yakuniy imtihon: faqat belgilangan kuni, bir urinish. Boshlangani qayta ochilsa o'sha savollar qaytadi. */
  async startExam(employeeId: number, examId: number) {
    return this.dataSource.transaction(async (manager) => {
      const t = await this.taker(manager, employeeId, examId);
      if (t.status === 'done' || t.status === 'missed') throw new BadRequestException('Bu imtihon topşirilgan, qayta topşirib bölmaydi.');
      if (t.examDate !== this.today().date) throw new BadRequestException(`Imtihon ${t.examDate} kuni ochiladi.`);
      let items = t.items;
      let startedAt = t.startedAt;
      if (t.status === 'pending' || !items) {
        items = pickExamItems(t.questions, t.count);
        const [row] = await manager.query(
          `UPDATE hr_guide_exam_takers SET status = 'started', items = $3::jsonb, started_at = now() WHERE exam_id = $1 AND employee_id = $2 RETURNING started_at AS "startedAt"`,
          [examId, employeeId, JSON.stringify(items)],
        );
        startedAt = row.startedAt;
      }
      return { examId, title: t.title, durationMin: t.durationMin, passPercent: t.passPercent, startedAt, questions: publicQuestions(items) };
    });
  }

  async submitExam(employeeId: number, examId: number, answers: number[]) {
    const result = await this.dataSource.transaction(async (manager) => {
      const t = await this.taker(manager, employeeId, examId);
      if (t.status !== 'started' || !t.items) throw new BadRequestException(t.status === 'pending' ? 'Avval imtihonni boşlang.' : 'Bu imtihon topşirilgan.');
      const graded = gradeAnswers(t.items, answers);
      const passed = graded.percent >= t.passPercent;
      await manager.query(
        `UPDATE hr_guide_exam_takers SET status = 'done', answers = $3::jsonb, percent = $4, passed = $5, finished_at = now() WHERE exam_id = $1 AND employee_id = $2`,
        [examId, employeeId, JSON.stringify(answers), graded.percent, passed],
      );
      return { percent: graded.percent, correct: graded.correct, total: graded.total, passed, passPercent: t.passPercent, title: t.title };
    });
    if (!result.passed) {
      const [emp] = await this.dataSource.query(`SELECT concat_ws(' ', last_name, first_name) AS name, filial_id AS "filialId" FROM employees WHERE id = $1`, [employeeId]);
      await this.notify.toStaff(`📉 ${esc(emp?.name ?? 'Xodim')} «${esc(result.title)}» kursi imtihonidan ötolmadi: ${result.percent} % (kerak ${result.passPercent} %).`, { filialId: emp?.filialId });
    }
    return result;
  }
}

function esc(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
