import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { UploadsService } from '../uploads/uploads.service.js';
import type { GuideDto, LessonDto } from './dto/guide.dto.js';
import {
  QUIZ_MAX, cleanFiles, cleanQuestions, gradeAnswers, lessonDone, publicQuestions, unlockedFlags, type LessonFile, type QuizQuestion,
} from './hr-course-logic.js';
import { isAllowedVideoUrl } from './hr-guide-logic.js';

/** Xodim kursni ko'ra oladimi (kurs `g`, xodim `e`). */
const ELIGIBLE = `e.status <> 'dismissed'
  AND (g.audience = 'all' OR (g.audience = 'probation' AND e.status = 'probation') OR (g.audience = 'active' AND e.status IN ('active', 'leave')))
  AND ((cardinality(g.department_ids) = 0 AND cardinality(g.position_ids) = 0)
       OR e.department_id = ANY(g.department_ids) OR e.position_id = ANY(g.position_ids))`;

/** Darsi tugagan: video bo'lsa ko'rilgan, test bo'lsa ishlangan (`l` dars, `p` progress). */
const LESSON_DONE = `(p.watched_at IS NOT NULL AND (jsonb_array_length(l.quiz) = 0 OR COALESCE(p.quiz_attempts, 0) > 0))`;

const COURSE_COLUMNS = `
  g.id, g.title, g.description, g.cover_url AS "coverUrl", g.kind, g.audience,
  g.department_ids AS "departmentIds", g.position_ids AS "positionIds",
  (SELECT coalesce(array_agg(d.name ORDER BY d.name), '{}') FROM hr_departments d WHERE d.id = ANY(g.department_ids)) AS "departmentNames",
  (SELECT coalesce(array_agg(ps.name ORDER BY ps.name), '{}') FROM hr_positions ps WHERE ps.id = ANY(g.position_ids)) AS "positionNames",
  g.is_published AS "published", g.sort, g.pass_percent AS "passPercent", g.exam_question_count AS "examQuestionCount",
  g.exam_duration_min AS "examDurationMin", jsonb_array_length(g.exam_questions)::int AS "examQuestionTotal", g.updated_at AS "updatedAt",
  (SELECT count(*)::int FROM hr_guide_lessons l WHERE l.guide_id = g.id) AS "lessonCount"`;

const COURSE_FROM = `
  FROM hr_guides g`;

const isOwnUpload = (url: string | null | undefined): url is string => Boolean(url && url.startsWith('/uploads/'));
const FULL_NAME = `concat_ws(' ', e.last_name, e.first_name)`;

type LessonRow = { id: number; sort: number; title: string; description: string | null; videoUrl: string | null; files: LessonFile[]; quiz: QuizQuestion[] };

/**
 * Yo'riqnoma onlayn kurs ko'rinishida: HR kurs va darslarni tuzadi (video, tavsif, PDF/rasm, dars testi).
 * Yo'riqnoma doim ochiq va jarimasiz (egasi qarori 26.12): minimal foiz, yakuniy imtihon va jarima yo'q,
 * har urinish natijasi saqlanadi. Dars testlari savollaridan sinovdagi xodimning testi tuziladi.
 */
@Injectable()
export class HrGuidesService {
  constructor(private readonly dataSource: DataSource, private readonly uploads: UploadsService) {}

  // ---------- HR: kurslar ----------

  list() {
    return this.dataSource.query(
      `SELECT ${COURSE_COLUMNS},
              (SELECT count(*)::int FROM employees e WHERE ${ELIGIBLE}) AS "learners", NULL AS "nextExam"
         ${COURSE_FROM} ORDER BY g.sort, g.id DESC`,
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
      `INSERT INTO hr_guides (title, description, cover_url, kind, audience, department_ids, position_ids, is_published, sort,
                              pass_percent, exam_question_count, exam_duration_min, exam_questions, created_by)
       VALUES ($1,$2,$3,$4,$5,$6::int[],$7::int[],$8,$9,$10,$11,$12,$13::jsonb,$14) RETURNING id`,
      [...v, userId],
    );
    return this.get(row.id);
  }

  async update(id: number, dto: GuideDto) {
    const before = await this.get(id);
    const v = await this.validateCourse(dto, id);
    await this.dataSource.query(
      `UPDATE hr_guides SET title = $2, description = $3, cover_url = $4, kind = $5, audience = $6, department_ids = $7::int[], position_ids = $8::int[],
              department_id = NULL, position_id = NULL,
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
    // O'chirilgan yoki birlashtirilgan bo'lim/lavozim id'lari tashlab yuboriladi: ochiq qolgan sahifa
    // yoki eski yozuv saqlashni to'smasin. Hammasi yo'qolsa, maqsad "hammaga"ga aylanib ketmasin.
    const askedDepartments = [...new Set(dto.departmentIds ?? [])];
    const askedPositions = [...new Set(dto.positionIds ?? [])];
    const departmentIds = await this.existingIds('hr_departments', askedDepartments);
    const positionIds = await this.existingIds('hr_positions', askedPositions);
    if ((askedDepartments.length || askedPositions.length) && !departmentIds.length && !positionIds.length) {
      throw new BadRequestException("Tanlangan lavozimlar endi yöq. Sahifani yangilab, qaytadan tanlang.");
    }
    if (dto.published) {
      const [{ n }] = id ? await this.dataSource.query(`SELECT count(*)::int AS n FROM hr_guide_lessons WHERE guide_id = $1`, [id]) : [{ n: 0 }];
      if (!n) throw new BadRequestException('Nashr qiliş uçun avval kamida bitta dars qöşing.');
    }
    // Kurs turi bitta (ommaviy): imtihon maydonlari bo'sh saqlanadi.
    return [
      dto.title.trim(), dto.description?.trim() || null, coverUrl, 'public', dto.audience, departmentIds, positionIds, dto.published, dto.sort ?? 0,
      null, null, null, JSON.stringify([]),
    ];
  }

  private async existingIds(table: 'hr_departments' | 'hr_positions', ids: number[]): Promise<number[]> {
    if (!ids.length) return [];
    const rows: Array<{ id: number }> = await this.dataSource.query(`SELECT id FROM ${table} WHERE id = ANY($1::int[]) ORDER BY id`, [ids]);
    return rows.map((r) => r.id);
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

  async forEmployee(employeeId: number) {
    return this.dataSource.query(
      `SELECT g.id, g.title, g.description, g.cover_url AS "coverUrl", g.kind, g.updated_at AS "updatedAt",
              (SELECT count(*)::int FROM hr_guide_lessons l WHERE l.guide_id = g.id) AS "lessonCount",
              (SELECT count(*)::int FROM hr_guide_lessons l LEFT JOIN hr_guide_progress p ON p.lesson_id = l.id AND p.employee_id = e.id
                WHERE l.guide_id = g.id AND ${LESSON_DONE}) AS "done",
              NULL AS "exam"
         FROM employees e JOIN hr_guides g ON g.is_published AND ${ELIGIBLE}
        WHERE e.id = $1
        ORDER BY g.sort, g.id DESC`,
      [employeeId],
    );
  }

  private async visibleCourse(employeeId: number, guideId: number) {
    const [course] = await this.dataSource.query(
      `SELECT g.id, g.title, g.description, g.cover_url AS "coverUrl", g.kind
         FROM employees e JOIN hr_guides g ON g.is_published AND ${ELIGIBLE} WHERE e.id = $1 AND g.id = $2`,
      [employeeId, guideId],
    );
    if (!course) throw new NotFoundException('Kurs topilmadi');
    return course;
  }

  /** Kurs ichi: darslar (ochiq/yopiq, tugagan), dars testlari javobsiz. */
  async courseForEmployee(employeeId: number, guideId: number) {
    const course = await this.visibleCourse(employeeId, guideId);
    await this.dataSource.query(
      `INSERT INTO hr_guide_views (guide_id, employee_id) VALUES ($1, $2) ON CONFLICT (guide_id, employee_id) DO UPDATE SET last_viewed_at = now()`,
      [guideId, employeeId],
    );
    const lessons = await this.lessonsWithProgress(employeeId, guideId);
    return { ...course, lessons, exams: [] };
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
}
