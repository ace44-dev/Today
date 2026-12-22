import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DataSource } from 'typeorm';
import { returnedRows } from '../common/returned-rows.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { ExamPapersService } from '../exam-papers/exam-papers.service.js';
import { RECORDINGS_DIR, RECORDING_MAX_BYTES } from '../exam-events/speaking-recordings.service.js';
import { sniffRecording } from '../speaking/recording-format.js';
import {
  MAX_OPEN_ANSWER, buildSnapshot, examStages, isOralSection, openQuestions, scoreSitting, shuffleOrder, unsupportedReason,
  type PaperSnapshot, type SittingAnswers, type SourcePaper,
} from '../exam-events/exam-event-logic.js';
import { HrNotifyService } from './hr-notify.service.js';
import { examAssignedText } from './hr-notify-logic.js';

const MAX_DURATION_SEC = 15 * 60;
const FULL_NAME = `trim(concat_ws(' ', e.last_name, e.first_name, e.middle_name))`;

/** Xodimlar uchun fan va til imtihonlari: HR varaqni tayinlaydi, xodim Mini App'da topshiradi, imtihonchi yozma/og'zaki qismini baholaydi. */
@Injectable()
export class HrExamsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly papers: ExamPapersService,
    private readonly notify: HrNotifyService,
  ) {}

  private scopeSql(scope: FilialScope, param: string) {
    return scope.all ? `(e.filial_id = ANY(${param}::int[]) OR e.filial_id IS NULL)` : `e.filial_id = ANY(${param}::int[])`;
  }

  /** Tayinlash uchun nashr qilingan xodim varaqlari; qo'llab-quvvatlanmaydiganlarning sababi ko'rsatiladi. */
  async papersForAssign() {
    const rows = await this.dataSource.query(`SELECT id FROM exam_papers WHERE audience = 'staff' AND status = 'published' ORDER BY subject, title`);
    const out: { id: number; title: string; subject: string; kind: string; durationMin: number | null; skills: string[]; unsupported: string | null }[] = [];
    for (const row of rows as { id: number }[]) {
      const paper = (await this.papers.get(row.id)) as SourcePaper;
      out.push({
        id: paper.id, title: paper.title, subject: paper.subject, kind: paper.kind, durationMin: paper.durationMin,
        skills: [...new Set(paper.sections.map((s) => s.skill))], unsupported: unsupportedReason(paper),
      });
    }
    return out;
  }

  async assignments(scope: FilialScope) {
    return this.dataSource.query(
      `SELECT a.id, a.status, a.created_at AS "createdAt", a.employee_id AS "employeeId", ${FULL_NAME} AS "employeeName", p.title AS "paperTitle", p.subject,
              t.id AS "attemptId", t.status AS "attemptStatus", t.score, t.max_score AS "maxScore", t.needs_grading AS "needsGrading"
       FROM hr_exam_assignments a JOIN employees e ON e.id = a.employee_id JOIN exam_papers p ON p.id = a.paper_id
       LEFT JOIN hr_exam_attempts t ON t.id = a.attempt_id
       WHERE a.status <> 'cancelled' AND ${this.scopeSql(scope, '$1')}
       ORDER BY (a.status IN ('pending', 'started')) DESC, a.created_at DESC LIMIT 150`, [scope.ids]);
  }

  async assign(userId: number, scope: FilialScope, paperId: number, employeeIds: number[]) {
    const paper = (await this.papers.get(paperId)) as SourcePaper & { status: string; audience?: string };
    if (paper.audience !== 'staff') throw new NotFoundException('Varaq topilmadi.');
    if (paper.status !== 'published') throw new BadRequestException('Varaq naşr qilinmagan.');
    const reason = unsupportedReason(paper);
    if (reason) throw new BadRequestException(reason);
    const allowed = await this.dataSource.query(
      `SELECT e.id FROM employees e WHERE e.id = ANY($1::int[]) AND e.status IN ('active', 'probation') AND ${this.scopeSql(scope, '$2')}`, [employeeIds, scope.ids]);
    if (allowed.length !== new Set(employeeIds).size) throw new NotFoundException('Xodim topilmadi yoki faol emas.');
    const created: number[] = [];
    for (const row of allowed as { id: number }[]) {
      const inserted = await this.dataSource.query(
        `INSERT INTO hr_exam_assignments (employee_id, paper_id, assigned_by) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING id`, [row.id, paperId, userId]);
      if (inserted.length) created.push(row.id);
    }
    if (created.length) void this.notify.toEmployees(created, examAssignedText(paper.title));
    return { created: created.length, skipped: allowed.length - created.length };
  }

  async cancel(id: number, scope: FilialScope) {
    const rows = returnedRows(await this.dataSource.query(
      `UPDATE hr_exam_assignments a SET status = 'cancelled' FROM employees e
       WHERE a.id = $1 AND a.status = 'pending' AND e.id = a.employee_id AND ${this.scopeSql(scope, '$2')} RETURNING a.id`, [id, scope.ids]));
    if (!rows.length) throw new NotFoundException('Kutilayotgan imtihon topilmadi.');
    return { ok: true };
  }

  /** Xodimning o'z imtihonlari (Mini App bosh sahifasi). */
  async mine(employeeId: number) {
    return this.dataSource.query(
      `SELECT a.id, a.status, p.title, p.subject, p.duration_min AS "durationMin", a.attempt_id AS "attemptId",
              t.status AS "attemptStatus", t.score, t.max_score AS "maxScore", t.needs_grading AS "needsGrading"
       FROM hr_exam_assignments a JOIN exam_papers p ON p.id = a.paper_id LEFT JOIN hr_exam_attempts t ON t.id = a.attempt_id
       WHERE a.employee_id = $1 AND a.status <> 'cancelled' AND (a.status IN ('pending', 'started') OR a.created_at > now() - interval '30 days')
       ORDER BY (a.status IN ('pending', 'started')) DESC, a.created_at DESC LIMIT 20`, [employeeId]);
  }

  async start(employeeId: number, assignmentId: number) {
    const [assignment] = await this.dataSource.query(
      `SELECT id, status, paper_id AS "paperId", attempt_id AS "attemptId" FROM hr_exam_assignments WHERE id = $1 AND employee_id = $2`, [assignmentId, employeeId]);
    if (!assignment || assignment.status === 'cancelled') throw new NotFoundException('Imtihon topilmadi.');
    if (assignment.status === 'done') throw new ConflictException('Bu imtihon allaqaçon topşirilgan.');
    if (assignment.status === 'started' && assignment.attemptId) return { attemptId: assignment.attemptId as number };
    const paper = (await this.papers.getWithSpeakingAudio(assignment.paperId)) as SourcePaper & { status: string };
    if (paper.status !== 'published') throw new BadRequestException('Varaq naşr qilinmagan.');
    const reason = unsupportedReason(paper);
    if (reason) throw new BadRequestException(reason);
    const snapshot = buildSnapshot(paper);
    return this.dataSource.transaction(async (manager) => {
      const [lock] = await manager.query(`SELECT status FROM hr_exam_assignments WHERE id = $1 FOR UPDATE`, [assignmentId]);
      if (lock.status !== 'pending') throw new ConflictException('Imtihon allaqaçon boşlangan.');
      const [attempt] = await manager.query(
        `INSERT INTO hr_exam_attempts (employee_id, paper_id, title, subject, snapshot, deadline_at)
         VALUES ($1, $2, $3, $4, $5, CASE WHEN $6::int IS NULL THEN NULL ELSE now() + make_interval(mins => $6::int) END) RETURNING id`,
        [employeeId, paper.id, paper.title.slice(0, 200), paper.subject, JSON.stringify(snapshot), paper.durationMin]);
      const order = snapshot.sections.flatMap((section) => shuffleOrder(section.questions.map((q) => q.id), attempt.id * 7919 + section.id));
      await manager.query(`UPDATE hr_exam_attempts SET question_order = $2 WHERE id = $1`, [attempt.id, JSON.stringify(order)]);
      await manager.query(`UPDATE hr_exam_assignments SET status = 'started', attempt_id = $2 WHERE id = $1`, [assignmentId, attempt.id]);
      return { attemptId: attempt.id as number };
    });
  }

  /** Varaq xodimga javob kalitisiz beriladi (o'quvchi imtihoni bilan bir xil shakl). */
  async getPaper(employeeId: number, attemptId: number) {
    const [row] = await this.dataSource.query(
      `SELECT t.id, t.status, t.title, t.subject, t.snapshot, t.question_order AS "order", ${FULL_NAME} AS "fullName",
              CASE WHEN t.deadline_at IS NULL THEN NULL ELSE GREATEST(0, EXTRACT(EPOCH FROM (t.deadline_at - now())))::int END AS "remainingSec"
       FROM hr_exam_attempts t JOIN employees e ON e.id = t.employee_id WHERE t.id = $1 AND t.employee_id = $2`, [attemptId, employeeId]);
    if (!row) throw new NotFoundException('Imtihon topilmadi.');
    if (row.status !== 'in_progress') throw new ConflictException('Imtihon tugagan.');
    const snapshot = row.snapshot as PaperSnapshot;
    const rank = new Map<number, number>((row.order as number[]).map((qid, index) => [qid, index]));
    const recorded = new Set<number>((await this.dataSource.query(`SELECT question_id AS "questionId" FROM hr_exam_recordings WHERE attempt_id = $1`, [attemptId]))
      .map((r: { questionId: number }) => r.questionId));
    const sections = snapshot.sections.map((section) => ({
      id: section.id, skill: section.skill, title: section.title, instructions: section.instructions, passage: section.passage, audioUrl: section.audioUrl ?? null,
      questions: [...section.questions].sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0)).map((q) => ({
        id: q.id, kind: q.kind, prompt: q.prompt, options: q.options, points: q.points, imageUrl: q.imageUrl ?? null,
        ...(isOralSection(section) ? { audioUrl: q.audioUrl ?? null, recorded: recorded.has(q.id) } : {}),
      })),
    }));
    return {
      sittingId: row.id as number, studentName: row.fullName as string, title: row.title as string, subject: row.subject as string,
      timeLimitMin: snapshot.durationMin, remainingSec: row.remainingSec as number | null, stages: examStages(sections, snapshot.durationMin), sections,
    };
  }

  async submit(employeeId: number, attemptId: number, rawAnswers: Record<string, number | string>) {
    return this.dataSource.transaction(async (manager) => {
      const [attempt] = await manager.query(
        `SELECT status, snapshot, (deadline_at IS NOT NULL AND now() > deadline_at) AS late FROM hr_exam_attempts WHERE id = $1 AND employee_id = $2 FOR UPDATE`, [attemptId, employeeId]);
      if (!attempt) throw new NotFoundException('Imtihon topilmadi.');
      if (attempt.status === 'submitted') throw new ConflictException('Bu imtihon allaqaçon topşirilgan.');
      const snapshot = attempt.snapshot as PaperSnapshot;
      const kinds = new Map(snapshot.sections.flatMap((section) => section.questions.map((q) => [String(q.id), q.kind] as const)));
      const answers: SittingAnswers = {};
      for (const [key, value] of Object.entries(rawAnswers ?? {})) {
        const kind = kinds.get(key);
        if (!kind) continue;
        if (typeof value === 'number' && Number.isInteger(value)) answers[key] = value;
        else if (typeof value === 'string') answers[key] = value.slice(0, kind === 'open' ? MAX_OPEN_ANSWER : 400);
      }
      const result = scoreSitting(snapshot, answers);
      await manager.query(
        `UPDATE hr_exam_attempts SET status = 'submitted', answers = $2, score = $3, max_score = $4, section_scores = $5, ended = $6, submitted_at = now(), needs_grading = $7 WHERE id = $1`,
        [attemptId, JSON.stringify(answers), result.score, result.maxScore, JSON.stringify(result.sections), attempt.late ? 'time' : 'completed', result.pending > 0]);
      await manager.query(`UPDATE hr_exam_assignments SET status = 'done' WHERE attempt_id = $1`, [attemptId]);
      return { saved: true, score: result.score, maxScore: result.maxScore, needsGrading: result.pending > 0, openCount: openQuestions(snapshot).length };
    });
  }

  async saveRecording(employeeId: number, attemptId: number, questionId: number, file: Express.Multer.File | undefined, durationSec?: unknown) {
    if (!file) throw new BadRequestException('Audio yozuv yuborilmadi.');
    if (file.size > RECORDING_MAX_BYTES) throw new BadRequestException(`Yozuv hajmi ${RECORDING_MAX_BYTES / 1024 / 1024} MB dan oşmasligi kerak.`);
    const format = sniffRecording(file.buffer);
    if (!format) throw new BadRequestException('Audio formati qöllab-quvvatlanmaydi.');
    const [attempt] = await this.dataSource.query(`SELECT status, snapshot FROM hr_exam_attempts WHERE id = $1 AND employee_id = $2`, [attemptId, employeeId]);
    if (!attempt) throw new NotFoundException('Imtihon topilmadi.');
    if (attempt.status !== 'in_progress') throw new ConflictException('Imtihon tugagan.');
    const snapshot = attempt.snapshot as PaperSnapshot;
    if (!snapshot.sections.some((s) => isOralSection(s) && s.questions.some((q) => q.id === questionId && q.kind === 'open'))) throw new BadRequestException('Bu savol oğzaki (Speaking) savol emas.');
    const seconds = Math.round(Number(durationSec));
    const duration = Number.isFinite(seconds) ? Math.max(0, Math.min(MAX_DURATION_SEC, seconds)) : null;
    await mkdir(RECORDINGS_DIR, { recursive: true });
    const fileName = `hr-${attemptId}-${questionId}-${randomBytes(8).toString('hex')}.${format.ext}`;
    await writeFile(join(RECORDINGS_DIR, fileName), file.buffer);
    await this.dataSource.query(
      `INSERT INTO hr_exam_recordings (attempt_id, question_id, file_name, mime, bytes, duration_sec) VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (attempt_id, question_id) DO UPDATE SET file_name = EXCLUDED.file_name, mime = EXCLUDED.mime, bytes = EXCLUDED.bytes, duration_sec = EXCLUDED.duration_sec, created_at = now()`,
      [attemptId, questionId, fileName, format.mime, file.size, duration]);
    return { saved: true, questionId };
  }
}
