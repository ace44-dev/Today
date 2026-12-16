import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsObject, IsOptional, Matches, Max, Min } from 'class-validator';
import { DataSource, type EntityManager } from 'typeorm';
import { returnedRows } from '../common/returned-rows.js';
import { ExamPapersService } from '../exam-papers/exam-papers.service.js';
import { TABLET_ONLINE_SECONDS } from '../exam-tablets/exam-tablets.service.js';
import { MAX_OPEN_ANSWER, buildSnapshot, countWords, openQuestions, parseManualScores, scoreSitting, shuffleOrder, unsupportedReason, type ManualScores, type PaperSnapshot, type SittingAnswers, type SourcePaper } from './exam-event-logic.js';

export class CreateExamEventDto {
  @Type(() => Number) @IsInt() @Min(1)
  paperId: number;

  @Type(() => Number) @IsInt() @Min(1)
  groupId: number;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Sana YYYY-MM-DD körinişida bölişi kerak.' })
  examDate: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(600)
  timeLimitMin?: number;

  /** Varaq fani guruh fanidan farq qilsa ham tayinlash. */
  @IsOptional() @IsBoolean()
  force?: boolean;
}

export class GradeSittingDto {
  @IsObject()
  scores: Record<string, unknown>;
}

export class SubmitSittingDto {
  @IsObject()
  answers: Record<string, unknown>;
}

const sameSubject = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const SITTING_COLUMNS = `s.id, s.student_id AS "studentId", i.full_name AS "fullName", i.phone1 AS phone, s.status, s.score, s.max_score AS "maxScore",
  s.ended, s.tablet_id AS "tabletId", s.started_at AS "startedAt", s.deadline_at AS "deadlineAt", s.submitted_at AS "submittedAt", s.needs_grading AS "needsGrading"`;

@Injectable()
export class ExamEventsService {
  constructor(private readonly dataSource: DataSource, private readonly papers: ExamPapersService) {}

  async createEvent(dto: CreateExamEventDto, userId: number) {
    if (Number.isNaN(Date.parse(`${dto.examDate}T00:00:00Z`))) throw new BadRequestException('Sana notöğri.');
    const paper = (await this.papers.get(dto.paperId)) as SourcePaper & { status: string };
    if (paper.status !== 'published') throw new BadRequestException('Varaq naşr qilinmagan. Avval muallif uni naşr qilsin.');
    const reason = unsupportedReason(paper);
    if (reason) throw new BadRequestException(reason);
    const [group] = await this.dataSource.query(`SELECT id, name, subject FROM groups WHERE id = $1`, [dto.groupId]);
    if (!group) throw new NotFoundException('Guruh topilmadi.');
    if (!dto.force && !sameSubject(paper.subject, group.subject)) {
      throw new ConflictException(`Varaq fani (${paper.subject}) guruh fani (${group.subject}) bilan mos emas. Baribir tayinlaş uçun tasdiqlang.`);
    }
    const [{ count }] = await this.dataSource.query(`SELECT count(*)::int AS count FROM group_members WHERE group_id = $1`, [dto.groupId]);
    if (!count) throw new BadRequestException('Guruhda öquvçi yöq.');
    const snapshot = buildSnapshot(paper);
    const timeLimit = dto.timeLimitMin ?? paper.durationMin ?? null;
    const id = await this.dataSource.transaction(async (manager) => {
      const existing = await manager.query(
        `SELECT 1 FROM exam_events WHERE paper_id = $1 AND group_id = $2 AND exam_date = $3`, [paper.id, dto.groupId, dto.examDate]);
      if (existing.length) throw new ConflictException('Bu guruhga şu varaq şu sanaga allaqaçon tayinlangan.');
      const [event] = await manager.query(
        `INSERT INTO exam_events (paper_id, group_id, title, kind, subject, exam_date, time_limit_min, paper_snapshot, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
        [paper.id, dto.groupId, paper.title, paper.kind, paper.subject, dto.examDate, timeLimit, JSON.stringify(snapshot), userId]);
      await manager.query(
        `INSERT INTO exam_sittings (event_id, student_id) SELECT $1, student_id FROM group_members WHERE group_id = $2`, [event.id, dto.groupId]);
      return event.id as number;
    });
    return this.getEvent(id);
  }

  /** Imtihonchi tanlaydigan nashr qilingan varaqlar; qo'llab-quvvatlanmaydiganlarning sababi ko'rsatiladi. */
  async publishedPapers() {
    const rows = await this.dataSource.query(
      `SELECT id FROM exam_papers WHERE status = 'published' ORDER BY subject, title`);
    const papers = await Promise.all(rows.map((row: { id: number }) => this.papers.get(row.id) as Promise<SourcePaper>));
    return papers.map((paper) => ({
      id: paper.id, title: paper.title, kind: paper.kind, subject: paper.subject, durationMin: paper.durationMin,
      unsupported: unsupportedReason(paper),
    }));
  }

  /** Imtihon tayinlanadigan faol guruhlar. */
  groupsForExam() {
    return this.dataSource.query(
      `SELECT g.id, g.name, g.subject, count(m.student_id)::int AS members
       FROM groups g LEFT JOIN group_members m ON m.group_id = g.id WHERE g.is_active GROUP BY g.id ORDER BY g.name`);
  }

  async listEvents(date?: string) {
    const params: unknown[] = [];
    let where = '';
    if (date) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new BadRequestException('Sana YYYY-MM-DD körinişida bölişi kerak.');
      params.push(date);
      where = 'WHERE e.exam_date = $1';
    }
    return this.dataSource.query(
      `SELECT e.id, e.title, e.kind, e.subject, e.exam_date::text AS "examDate", e.time_limit_min AS "timeLimitMin", e.status,
              g.id AS "groupId", g.name AS "groupName",
              count(s.id)::int AS total,
              count(*) FILTER (WHERE s.status = 'waiting')::int AS waiting,
              count(*) FILTER (WHERE s.status = 'in_progress')::int AS "inProgress",
              count(*) FILTER (WHERE s.status = 'submitted')::int AS submitted,
              count(*) FILTER (WHERE s.status = 'absent')::int AS absent,
              count(*) FILTER (WHERE s.needs_grading)::int AS ungraded,
              round(avg(s.score * 100.0 / NULLIF(s.max_score, 0)) FILTER (WHERE s.status = 'submitted'))::int AS "avgPercent"
       FROM exam_events e JOIN groups g ON g.id = e.group_id LEFT JOIN exam_sittings s ON s.event_id = e.id
       ${where} GROUP BY e.id, g.id ORDER BY e.exam_date DESC, e.id DESC LIMIT 100`, params);
  }

  async getEvent(id: number) {
    const [event] = await this.dataSource.query(
      `SELECT e.id, e.title, e.kind, e.subject, e.exam_date::text AS "examDate", e.time_limit_min AS "timeLimitMin", e.status,
              g.id AS "groupId", g.name AS "groupName",
              (SELECT COALESCE(sum((q->>'points')::int), 0)::int FROM jsonb_array_elements(e.paper_snapshot->'sections') sec,
                      jsonb_array_elements(sec->'questions') q) AS "maxScore",
              EXISTS (SELECT 1 FROM jsonb_array_elements(e.paper_snapshot->'sections') sec, jsonb_array_elements(sec->'questions') q
                      WHERE q->>'kind' = 'open') AS "hasOpen"
       FROM exam_events e JOIN groups g ON g.id = e.group_id WHERE e.id = $1`, [id]);
    if (!event) throw new NotFoundException('Imtihon topilmadi.');
    const sittings = await this.dataSource.query(
      `SELECT ${SITTING_COLUMNS} FROM exam_sittings s JOIN student_intakes i ON i.id = s.student_id WHERE s.event_id = $1 ORDER BY i.full_name`, [id]);
    return { ...event, sittings };
  }

  /** Yopishda kutayotganlar "kelmadi" bo'ladi; testda o'tirganlar bo'lsa yopib bo'lmaydi. */
  async closeEvent(id: number) {
    return this.dataSource.transaction(async (manager) => {
      const [event] = await manager.query(`SELECT status FROM exam_events WHERE id = $1 FOR UPDATE`, [id]);
      if (!event) throw new NotFoundException('Imtihon topilmadi.');
      const [busy] = await manager.query(`SELECT 1 FROM exam_sittings WHERE event_id = $1 AND status = 'in_progress' LIMIT 1`, [id]);
      if (busy) throw new ConflictException('Testda ötirgan öquvçilar bor. Avval ular topşirsin yoki bekor qiling.');
      await manager.query(`UPDATE exam_sittings SET status = 'absent' WHERE event_id = $1 AND status = 'waiting'`, [id]);
      await manager.query(`UPDATE exam_events SET status = 'closed' WHERE id = $1`, [id]);
      return { ok: true };
    });
  }

  /** O'quvchini tasodifiy bo'sh, yoniq planshetga qo'yadi va test boshlanadi. */
  async startSitting(id: number) {
    return this.dataSource.transaction(async (manager) => {
      const [sitting] = await manager.query(
        `SELECT s.id, s.status, s.student_id AS "studentId", i.full_name AS "fullName", e.status AS "eventStatus", e.title,
                e.time_limit_min AS "timeLimitMin", e.paper_snapshot AS snapshot
         FROM exam_sittings s JOIN exam_events e ON e.id = s.event_id JOIN student_intakes i ON i.id = s.student_id
         WHERE s.id = $1 FOR UPDATE OF s`, [id]);
      if (!sitting) throw new NotFoundException('Topşiriş yozuvi topilmadi.');
      if (sitting.eventStatus !== 'open') throw new ConflictException('Imtihon yopilgan.');
      if (sitting.status !== 'waiting') throw new ConflictException('Bu öquvçi allaqaçon boşlagan yoki topşirgan.');
      const [onTablet] = await manager.query(`SELECT id FROM exam_tablets WHERE student_id = $1`, [sitting.studentId]);
      if (onTablet) throw new ConflictException('Bu öquvçi allaqaçon planşetda test topşiryapti.');
      const free = await manager.query(
        `SELECT id FROM exam_tablets WHERE student_id IS NULL AND last_seen > now() - make_interval(secs => ${TABLET_ONLINE_SECONDS})
         ORDER BY random() LIMIT 1 FOR UPDATE SKIP LOCKED`);
      if (!free[0]) throw new ConflictException('Böş planşet yöq. Planşet sahifasi oçiq va kutiş rejimida ekanini tekşiring.');
      const snapshot = sitting.snapshot as PaperSnapshot;
      const order = snapshot.sections.flatMap((section) => shuffleOrder(section.questions.map((q) => q.id), id * 7919 + section.id));
      await manager.query(
        `UPDATE exam_sittings SET status = 'in_progress', question_order = $2, started_at = now(),
                deadline_at = CASE WHEN $3::int IS NULL THEN NULL ELSE now() + make_interval(mins => $3::int) END, tablet_id = $4
         WHERE id = $1`, [id, JSON.stringify(order), sitting.timeLimitMin, free[0].id]);
      await manager.query(
        `UPDATE exam_tablets SET student_id = $2, student_name = $3, subject = $4, mode = 'paper', cefr = NULL, phase = 'test',
                started_at = now(), sitting_id = $5 WHERE id = $1`,
        [free[0].id, sitting.studentId, sitting.fullName, sitting.title.slice(0, 100), id]);
      return { tabletId: free[0].id as number };
    });
  }

  /** Testdagini bekor qiladi: javoblar saqlanmaydi, o'quvchi navbatga qaytadi, planshet bo'shaydi. */
  async cancelSitting(id: number) {
    return this.dataSource.transaction(async (manager) => {
      const [sitting] = await manager.query(`SELECT status FROM exam_sittings WHERE id = $1 FOR UPDATE`, [id]);
      if (!sitting) throw new NotFoundException('Topşiriş yozuvi topilmadi.');
      if (sitting.status !== 'in_progress') throw new ConflictException('Faqat testdagi öquvçini bekor qiliş mumkin.');
      await manager.query(
        `UPDATE exam_sittings SET status = 'waiting', question_order = NULL, answers = NULL, started_at = NULL, deadline_at = NULL, tablet_id = NULL WHERE id = $1`, [id]);
      await this.releaseTablet(manager, id);
      return { ok: true };
    });
  }

  async markAbsent(id: number) {
    const rows = returnedRows(await this.dataSource.query(`UPDATE exam_sittings SET status = 'absent' WHERE id = $1 AND status = 'waiting' RETURNING id`, [id]));
    if (!rows.length) throw new ConflictException('Faqat kutayotgan öquvçini "kelmadi" deb belgilaş mumkin.');
    return { ok: true };
  }

  /** Planshet uchun varaq: to'g'ri javoblarsiz, shu o'quvchining savol tartibida. */
  async getPaper(id: number) {
    const [row] = await this.dataSource.query(
      `SELECT s.id, s.status, s.question_order AS "order", s.deadline_at AS "deadlineAt", i.full_name AS "fullName",
              e.title, e.subject, e.time_limit_min AS "timeLimitMin", e.paper_snapshot AS snapshot,
              CASE WHEN s.deadline_at IS NULL THEN NULL ELSE GREATEST(0, EXTRACT(EPOCH FROM (s.deadline_at - now())))::int END AS "remainingSec"
       FROM exam_sittings s JOIN exam_events e ON e.id = s.event_id JOIN student_intakes i ON i.id = s.student_id WHERE s.id = $1`, [id]);
    if (!row) throw new NotFoundException('Topşiriş yozuvi topilmadi.');
    if (row.status !== 'in_progress') throw new ConflictException('Imtihon boşlanmagan yoki tugagan.');
    const snapshot = row.snapshot as PaperSnapshot;
    const rank = new Map<number, number>((row.order as number[]).map((qid, index) => [qid, index]));
    const sections = snapshot.sections.map((section) => ({
      id: section.id, skill: section.skill, title: section.title, instructions: section.instructions, passage: section.passage, audioUrl: section.audioUrl ?? null,
      questions: [...section.questions].sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0))
        .map((q) => ({ id: q.id, kind: q.kind, prompt: q.prompt, options: q.options, points: q.points, imageUrl: q.imageUrl ?? null })),
    }));
    return { sittingId: row.id, studentName: row.fullName, title: row.title, subject: row.subject, timeLimitMin: row.timeLimitMin, remainingSec: row.remainingSec, sections };
  }

  /** Javoblarni qabul qiladi va hisoblaydi. Muddatdan keyin kelsa ham qabul qilinadi (`ended = time`). */
  async submit(id: number, dto: SubmitSittingDto) {
    return this.dataSource.transaction(async (manager) => {
      const [sitting] = await manager.query(
        `SELECT s.status, (s.deadline_at IS NOT NULL AND now() > s.deadline_at) AS late, e.paper_snapshot AS snapshot
         FROM exam_sittings s JOIN exam_events e ON e.id = s.event_id WHERE s.id = $1 FOR UPDATE OF s`, [id]);
      if (!sitting) throw new NotFoundException('Topşiriş yozuvi topilmadi.');
      if (sitting.status === 'submitted') throw new ConflictException('Bu imtihon allaqaçon topşirilgan.');
      if (sitting.status !== 'in_progress') throw new ConflictException('Imtihon boşlanmagan.');
      const snapshot = sitting.snapshot as PaperSnapshot;
      const kinds = new Map(snapshot.sections.flatMap((section) => section.questions.map((q) => [String(q.id), q.kind] as const)));
      const answers: SittingAnswers = {};
      for (const [key, value] of Object.entries(dto.answers)) {
        const kind = kinds.get(key);
        if (!kind) continue;
        if (typeof value === 'number' && Number.isInteger(value)) answers[key] = value;
        else if (typeof value === 'string') answers[key] = value.slice(0, kind === 'open' ? MAX_OPEN_ANSWER : 400);
      }
      const result = scoreSitting(snapshot, answers);
      await manager.query(
        `UPDATE exam_sittings SET status = 'submitted', answers = $2, score = $3, max_score = $4, section_scores = $5,
                ended = $6, submitted_at = now(), needs_grading = $7 WHERE id = $1`,
        [id, JSON.stringify(answers), result.score, result.maxScore, JSON.stringify(result.sections), sitting.late ? 'time' : 'completed', result.pending > 0]);
      await manager.query(`UPDATE exam_tablets SET phase = 'done' WHERE sitting_id = $1`, [id]);
      return { saved: true, score: result.score, maxScore: result.maxScore, ended: sitting.late ? 'time' : 'completed' };
    });
  }

  /** Imtihonchi baholashi uchun: topshirilgan ochiq (yozma) javoblar, so'z soni va qo'yilgan ballar. */
  async getSittingAnswers(id: number) {
    const [row] = await this.dataSource.query(
      `SELECT s.status, s.answers, s.manual_scores AS "manualScores", s.score, s.max_score AS "maxScore", s.needs_grading AS "needsGrading", i.full_name AS "fullName", e.title,
              e.paper_snapshot AS snapshot
       FROM exam_sittings s JOIN exam_events e ON e.id = s.event_id JOIN student_intakes i ON i.id = s.student_id WHERE s.id = $1`, [id]);
    if (!row) throw new NotFoundException('Topshirish yozuvi topilmadi.');
    if (row.status !== 'submitted') throw new ConflictException('Faqat topshirilgan imtihonni baholash mumkin.');
    const answers = (row.answers ?? {}) as SittingAnswers;
    const manual = (row.manualScores ?? {}) as ManualScores;
    const items = openQuestions(row.snapshot as PaperSnapshot).map(({ sectionTitle, question }) => {
      const given = answers[String(question.id)];
      const text = typeof given === 'string' ? given : '';
      return { questionId: question.id, sectionTitle, prompt: question.prompt, imageUrl: question.imageUrl ?? null, points: question.points, answer: text, words: countWords(text), score: typeof manual[String(question.id)] === 'number' ? manual[String(question.id)] : null };
    });
    return { fullName: row.fullName, title: row.title, score: row.score, maxScore: row.maxScore, needsGrading: row.needsGrading, items };
  }

  /** Imtihonchi yozma javoblarga ball qo'yadi; umumiy natija avtomatik qismi bilan qayta hisoblanadi. */
  async gradeSitting(id: number, dto: GradeSittingDto) {
    return this.dataSource.transaction(async (manager) => {
      const [row] = await manager.query(
        `SELECT s.status, s.answers, s.manual_scores AS "manualScores", e.paper_snapshot AS snapshot
         FROM exam_sittings s JOIN exam_events e ON e.id = s.event_id WHERE s.id = $1 FOR UPDATE OF s`, [id]);
      if (!row) throw new NotFoundException('Topshirish yozuvi topilmadi.');
      if (row.status !== 'submitted') throw new ConflictException('Faqat topshirilgan imtihonni baholash mumkin.');
      const snapshot = row.snapshot as PaperSnapshot;
      const parsed = parseManualScores(snapshot, dto.scores);
      if ('error' in parsed) throw new BadRequestException(parsed.error);
      const merged: ManualScores = { ...((row.manualScores ?? {}) as ManualScores), ...parsed.scores };
      const result = scoreSitting(snapshot, (row.answers ?? {}) as SittingAnswers, merged);
      await manager.query(
        `UPDATE exam_sittings SET manual_scores = $2, score = $3, section_scores = $4, needs_grading = $5 WHERE id = $1`,
        [id, JSON.stringify(merged), result.score, JSON.stringify(result.sections), result.pending > 0]);
      return { score: result.score, maxScore: result.maxScore, needsGrading: result.pending > 0 };
    });
  }

  private async releaseTablet(manager: EntityManager, sittingId: number) {
    await manager.query(
      `UPDATE exam_tablets SET student_id = NULL, student_name = NULL, subject = NULL, mode = NULL, cefr = NULL, phase = NULL,
              started_at = NULL, sitting_id = NULL WHERE sitting_id = $1`, [sittingId]);
  }
}
