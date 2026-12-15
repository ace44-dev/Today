import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsObject, IsOptional, Matches, Max, Min } from 'class-validator';
import { DataSource, type EntityManager } from 'typeorm';
import { returnedRows } from '../common/returned-rows.js';
import { ExamPapersService } from '../exam-papers/exam-papers.service.js';
import { TABLET_ONLINE_SECONDS } from '../exam-tablets/exam-tablets.service.js';
import { buildSnapshot, scoreSitting, shuffleOrder, unsupportedReason, type PaperSnapshot, type SittingAnswers, type SourcePaper } from './exam-event-logic.js';

export class CreateExamEventDto {
  @Type(() => Number) @IsInt() @Min(1)
  paperId: number;

  @Type(() => Number) @IsInt() @Min(1)
  groupId: number;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Sana YYYY-MM-DD ko‘rinishida bo‘lishi kerak.' })
  examDate: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(600)
  timeLimitMin?: number;

  /** Varaq fani guruh fanidan farq qilsa ham tayinlash. */
  @IsOptional() @IsBoolean()
  force?: boolean;
}

export class SubmitSittingDto {
  @IsObject()
  answers: Record<string, unknown>;
}

const sameSubject = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const SITTING_COLUMNS = `s.id, s.student_id AS "studentId", i.full_name AS "fullName", i.phone1 AS phone, s.status, s.score, s.max_score AS "maxScore",
  s.ended, s.tablet_id AS "tabletId", s.started_at AS "startedAt", s.deadline_at AS "deadlineAt", s.submitted_at AS "submittedAt"`;

@Injectable()
export class ExamEventsService {
  constructor(private readonly dataSource: DataSource, private readonly papers: ExamPapersService) {}

  async createEvent(dto: CreateExamEventDto, userId: number) {
    if (Number.isNaN(Date.parse(`${dto.examDate}T00:00:00Z`))) throw new BadRequestException('Sana noto‘g‘ri.');
    const paper = (await this.papers.get(dto.paperId)) as SourcePaper & { status: string };
    if (paper.status !== 'published') throw new BadRequestException('Varaq nashr qilinmagan. Avval muallif uni nashr qilsin.');
    const reason = unsupportedReason(paper);
    if (reason) throw new BadRequestException(reason);
    const [group] = await this.dataSource.query(`SELECT id, name, subject FROM groups WHERE id = $1`, [dto.groupId]);
    if (!group) throw new NotFoundException('Guruh topilmadi.');
    if (!dto.force && !sameSubject(paper.subject, group.subject)) {
      throw new ConflictException(`Varaq fani (${paper.subject}) guruh fani (${group.subject}) bilan mos emas. Baribir tayinlash uchun tasdiqlang.`);
    }
    const [{ count }] = await this.dataSource.query(`SELECT count(*)::int AS count FROM group_members WHERE group_id = $1`, [dto.groupId]);
    if (!count) throw new BadRequestException('Guruhda o‘quvchi yo‘q.');
    const snapshot = buildSnapshot(paper);
    const timeLimit = dto.timeLimitMin ?? paper.durationMin ?? null;
    const id = await this.dataSource.transaction(async (manager) => {
      const existing = await manager.query(
        `SELECT 1 FROM exam_events WHERE paper_id = $1 AND group_id = $2 AND exam_date = $3`, [paper.id, dto.groupId, dto.examDate]);
      if (existing.length) throw new ConflictException('Bu guruhga shu varaq shu sanaga allaqachon tayinlangan.');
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
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new BadRequestException('Sana YYYY-MM-DD ko‘rinishida bo‘lishi kerak.');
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
              round(avg(s.score * 100.0 / NULLIF(s.max_score, 0)) FILTER (WHERE s.status = 'submitted'))::int AS "avgPercent"
       FROM exam_events e JOIN groups g ON g.id = e.group_id LEFT JOIN exam_sittings s ON s.event_id = e.id
       ${where} GROUP BY e.id, g.id ORDER BY e.exam_date DESC, e.id DESC LIMIT 100`, params);
  }

  async getEvent(id: number) {
    const [event] = await this.dataSource.query(
      `SELECT e.id, e.title, e.kind, e.subject, e.exam_date::text AS "examDate", e.time_limit_min AS "timeLimitMin", e.status,
              g.id AS "groupId", g.name AS "groupName",
              (SELECT COALESCE(sum((q->>'points')::int), 0)::int FROM jsonb_array_elements(e.paper_snapshot->'sections') sec,
                      jsonb_array_elements(sec->'questions') q) AS "maxScore"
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
      if (busy) throw new ConflictException('Testda o‘tirgan o‘quvchilar bor. Avval ular topshirsin yoki bekor qiling.');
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
      if (!sitting) throw new NotFoundException('Topshirish yozuvi topilmadi.');
      if (sitting.eventStatus !== 'open') throw new ConflictException('Imtihon yopilgan.');
      if (sitting.status !== 'waiting') throw new ConflictException('Bu o‘quvchi allaqachon boshlagan yoki topshirgan.');
      const [onTablet] = await manager.query(`SELECT id FROM exam_tablets WHERE student_id = $1`, [sitting.studentId]);
      if (onTablet) throw new ConflictException('Bu o‘quvchi allaqachon planshetda test topshiryapti.');
      const free = await manager.query(
        `SELECT id FROM exam_tablets WHERE student_id IS NULL AND last_seen > now() - make_interval(secs => ${TABLET_ONLINE_SECONDS})
         ORDER BY random() LIMIT 1 FOR UPDATE SKIP LOCKED`);
      if (!free[0]) throw new ConflictException('Bo‘sh planshet yo‘q. Planshet sahifasi ochiq va kutish rejimida ekanini tekshiring.');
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
      if (!sitting) throw new NotFoundException('Topshirish yozuvi topilmadi.');
      if (sitting.status !== 'in_progress') throw new ConflictException('Faqat testdagi o‘quvchini bekor qilish mumkin.');
      await manager.query(
        `UPDATE exam_sittings SET status = 'waiting', question_order = NULL, answers = NULL, started_at = NULL, deadline_at = NULL, tablet_id = NULL WHERE id = $1`, [id]);
      await this.releaseTablet(manager, id);
      return { ok: true };
    });
  }

  async markAbsent(id: number) {
    const rows = returnedRows(await this.dataSource.query(`UPDATE exam_sittings SET status = 'absent' WHERE id = $1 AND status = 'waiting' RETURNING id`, [id]));
    if (!rows.length) throw new ConflictException('Faqat kutayotgan o‘quvchini "kelmadi" deb belgilash mumkin.');
    return { ok: true };
  }

  /** Planshet uchun varaq: to'g'ri javoblarsiz, shu o'quvchining savol tartibida. */
  async getPaper(id: number) {
    const [row] = await this.dataSource.query(
      `SELECT s.id, s.status, s.question_order AS "order", s.deadline_at AS "deadlineAt", i.full_name AS "fullName",
              e.title, e.subject, e.time_limit_min AS "timeLimitMin", e.paper_snapshot AS snapshot,
              CASE WHEN s.deadline_at IS NULL THEN NULL ELSE GREATEST(0, EXTRACT(EPOCH FROM (s.deadline_at - now())))::int END AS "remainingSec"
       FROM exam_sittings s JOIN exam_events e ON e.id = s.event_id JOIN student_intakes i ON i.id = s.student_id WHERE s.id = $1`, [id]);
    if (!row) throw new NotFoundException('Topshirish yozuvi topilmadi.');
    if (row.status !== 'in_progress') throw new ConflictException('Imtihon boshlanmagan yoki tugagan.');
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
      if (!sitting) throw new NotFoundException('Topshirish yozuvi topilmadi.');
      if (sitting.status === 'submitted') throw new ConflictException('Bu imtihon allaqachon topshirilgan.');
      if (sitting.status !== 'in_progress') throw new ConflictException('Imtihon boshlanmagan.');
      const snapshot = sitting.snapshot as PaperSnapshot;
      const known = new Set(snapshot.sections.flatMap((section) => section.questions.map((q) => String(q.id))));
      const answers: SittingAnswers = {};
      for (const [key, value] of Object.entries(dto.answers)) {
        if (!known.has(key)) continue;
        if (typeof value === 'number' && Number.isInteger(value)) answers[key] = value;
        else if (typeof value === 'string') answers[key] = value.slice(0, 400);
      }
      const result = scoreSitting(snapshot, answers);
      await manager.query(
        `UPDATE exam_sittings SET status = 'submitted', answers = $2, score = $3, max_score = $4, section_scores = $5,
                ended = $6, submitted_at = now() WHERE id = $1`,
        [id, JSON.stringify(answers), result.score, result.maxScore, JSON.stringify(result.sections), sitting.late ? 'time' : 'completed']);
      await manager.query(`UPDATE exam_tablets SET phase = 'done' WHERE sitting_id = $1`, [id]);
      return { saved: true, score: result.score, maxScore: result.maxScore, ended: sitting.late ? 'time' : 'completed' };
    });
  }

  private async releaseTablet(manager: EntityManager, sittingId: number) {
    await manager.query(
      `UPDATE exam_tablets SET student_id = NULL, student_name = NULL, subject = NULL, mode = NULL, cefr = NULL, phase = NULL,
              started_at = NULL, sitting_id = NULL WHERE sitting_id = $1`, [sittingId]);
  }
}
