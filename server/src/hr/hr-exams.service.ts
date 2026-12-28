import { BadRequestException, ConflictException, HttpException, HttpStatus, Injectable, Logger, NotFoundException, UnauthorizedException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DataSource, type EntityManager } from 'typeorm';
import { returnedRows } from '../common/returned-rows.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { ExamPapersService } from '../exam-papers/exam-papers.service.js';
import { RECORDINGS_DIR, RECORDING_MAX_BYTES } from '../exam-events/speaking-recordings.service.js';
import { sniffRecording } from '../speaking/recording-format.js';
import {
  MAX_OPEN_ANSWER, buildSnapshot, countWords, parseManualScores, type ManualScores, examStages, isOralSection, openQuestions, scoreSitting, shuffleOrder, unsupportedReason,
  type PaperSnapshot, type SittingAnswers, type SourcePaper,
} from '../exam-events/exam-event-logic.js';
import { HrNotifyService } from './hr-notify.service.js';
import { examAssignedText, examResultText } from './hr-notify-logic.js';
import { examLevel, type ExamLevel } from './hr-exam-levels.js';
import { issueEmployeeCredentials } from './hr-exam-credentials.js';
import { attemptDeadline, examNoticeText, parseWindow, placeLabel, rankEmployees, windowLabel, windowState, type ExamMode } from './hr-exam-session-logic.js';
import { decryptPassword } from '../students/password-vault.js';
import { ExamAiGraderService } from '../exam-events/exam-ai-grader.service.js';

const MAX_DURATION_SEC = 15 * 60;
const LOGIN_MAX_FAILURES = 6;
const LOGIN_LOCK_MS = 5 * 60 * 1000;
const KIOSK_TOKEN_HOURS = 12;
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const FULL_NAME = `trim(concat_ws(' ', e.last_name, e.first_name, e.middle_name))`;

/** Xodimlar uchun fan va til imtihonlari: HR varaqni tayinlaydi, xodim Mini App'da topshiradi, imtihonchi yozma/og'zaki qismini baholaydi. */
/** Natijasi yakunlangan (baholash kutilmayotgan) qatorga daraja qo'shadi. */
function withLevel<T extends { subject?: unknown; score?: unknown; maxScore?: unknown; needsGrading?: unknown }>(row: T): T & { level: ExamLevel | null } {
  const done = row.needsGrading === false && typeof row.score === 'number' && typeof row.maxScore === 'number' && typeof row.subject === 'string';
  return { ...row, level: done ? examLevel(row.subject as string, row.score as number, row.maxScore as number) : null };
}

/** Imtihon kimlarga: tanlangan xodimlar yoki guruh (fan o'qituvchilari, bo'lim, sinovdagilar, hammasi). */
export type ExamTarget = { kind: 'subject' | 'department' | 'probation' | 'all'; departmentId?: number };
export type ExamSchedule = { date: string; from: string; to: string; mode: ExamMode; filialId?: number | null; room?: string | null };

/** Tayinlash qatoriga seans vaqti va joyini qo'shadi. */
const SESSION_COLS = `s.starts_at AS "startsAt", s.ends_at AS "endsAt", s.mode, sf.name AS "sessionFilial", s.room`;
const SESSION_JOIN = `LEFT JOIN hr_exam_sessions s ON s.id = a.session_id LEFT JOIN filials sf ON sf.id = s.filial_id`;
function withPlace<T extends { mode?: ExamMode | null; sessionFilial?: string | null; room?: string | null }>(row: T) {
  return { ...row, place: row.mode ? placeLabel(row.mode, row.sessionFilial ?? null, row.room ?? null) : null };
}

@Injectable()
export class HrExamsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(HrExamsService.name);
  private timer?: NodeJS.Timeout;
  private readonly loginFailures = new Map<string, { count: number; until: number }>();

  constructor(
    private readonly dataSource: DataSource,
    private readonly papers: ExamPapersService,
    private readonly notify: HrNotifyService,
    private readonly aiGrader: ExamAiGraderService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.markMissed().catch((error) => this.logger.warn(`Imtihon: ${error instanceof Error ? error.message : error}`)), 10 * 60_000);
  }

  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  /** Vaqti tugagan seansda boshlanmagan tayinlashlar "kirmadi" bo'ladi (oylikda past natija kabi jarima). */
  async markMissed(): Promise<number> {
    const rows = returnedRows(await this.dataSource.query(
      `UPDATE hr_exam_assignments a SET status = 'missed' FROM hr_exam_sessions s
        WHERE a.session_id = s.id AND a.status = 'pending' AND s.ends_at < now() RETURNING a.id`));
    return rows.length;
  }

  private scopeSql(scope: FilialScope, param: string) {
    return scope.all ? `(e.filial_id = ANY(${param}::int[]) OR e.filial_id IS NULL)` : `e.filial_id = ANY(${param}::int[])`;
  }

  /**
   * Tayinlash uchun nashr qilingan varaqlar. HR varaq tuzmaydi: savol tuzuvchi (muallif) nashr qilgan
   * varaqlar va avval tuzilgan xodim varaqlari ishlatiladi; qo'llab-quvvatlanmaydiganlarning sababi ko'rsatiladi.
   */
  async papersForAssign() {
    const rows = await this.dataSource.query(
      `SELECT p.id, u.full_name AS "authorName" FROM exam_papers p LEFT JOIN users u ON u.id = p.created_by
       WHERE p.status = 'published' ORDER BY p.subject, p.title`);
    const out: { id: number; title: string; subject: string; kind: string; durationMin: number | null; skills: string[]; questions: number; authorName: string | null; unsupported: string | null }[] = [];
    for (const row of rows as { id: number; authorName: string | null }[]) {
      const paper = (await this.papers.get(row.id)) as SourcePaper;
      out.push({
        id: paper.id, title: paper.title, subject: paper.subject, kind: paper.kind, durationMin: paper.durationMin,
        skills: [...new Set(paper.sections.map((s) => s.skill))], questions: paper.sections.reduce((n, s) => n + s.questions.length, 0),
        authorName: row.authorName, unsupported: unsupportedReason(paper),
      });
    }
    return out;
  }

  async assignments(scope: FilialScope) {
    await this.markMissed();
    const rows = await this.dataSource.query(
      `SELECT a.id, a.status, a.created_at AS "createdAt", a.employee_id AS "employeeId", ${FULL_NAME} AS "employeeName", p.title AS "paperTitle", p.subject,
              t.id AS "attemptId", t.status AS "attemptStatus", t.score, t.max_score AS "maxScore", t.needs_grading AS "needsGrading", ${SESSION_COLS}
       FROM hr_exam_assignments a JOIN employees e ON e.id = a.employee_id JOIN exam_papers p ON p.id = a.paper_id
       LEFT JOIN hr_exam_attempts t ON t.id = a.attempt_id ${SESSION_JOIN}
       WHERE a.status <> 'cancelled' AND ${this.scopeSql(scope, '$1')}
       ORDER BY (a.status IN ('pending', 'started')) DESC, a.created_at DESC LIMIT 150`, [scope.ids]);
    return rows.map(withLevel).map(withPlace);
  }

  async assign(userId: number, scope: FilialScope, paperId: number, employeeIds: number[]) {
    const paper = (await this.papers.get(paperId)) as SourcePaper & { status: string; audience?: string };
    if (paper.status !== 'published') throw new BadRequestException('Varaq naşr qilinmagan.');
    const reason = unsupportedReason(paper);
    if (reason) throw new BadRequestException(reason);
    const allowed = await this.dataSource.query(
      `SELECT e.id FROM employees e WHERE e.id = ANY($1::int[]) AND e.status IN ('active', 'probation') AND ${this.scopeSql(scope, '$2')}`, [employeeIds, scope.ids]);
    if (allowed.length !== new Set(employeeIds).size) throw new NotFoundException('Xodim topilmadi yoki faol emas.');
    const created: number[] = [];
    for (const row of allowed as { id: number }[]) {
      const inserted = returnedRows(await this.dataSource.query(
        `INSERT INTO hr_exam_assignments (employee_id, paper_id, assigned_by) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING id`, [row.id, paperId, userId]));
      if (inserted.length) created.push(row.id);
    }
    await issueEmployeeCredentials(this.dataSource, created);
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

  /**
   * Qurilmada (planşet yoki kompyuter) HR nazoratida topşirish: HR hisobi xodim nomidan imtihonni boşlaydi va topşiradi.
   * Xodim filial doirasida topiladi; boşqa filial xodimiga tegib bö‘lmaydi.
   */
  private async deviceEmployee(table: 'attempt' | 'assignment', id: number, scope: FilialScope): Promise<number> {
    const sql = table === 'attempt'
      ? `SELECT t.employee_id AS id FROM hr_exam_attempts t JOIN employees e ON e.id = t.employee_id WHERE t.id = $1 AND ${this.scopeSql(scope, '$2')}`
      : `SELECT a.employee_id AS id FROM hr_exam_assignments a JOIN employees e ON e.id = a.employee_id WHERE a.id = $1 AND ${this.scopeSql(scope, '$2')}`;
    const [row] = await this.dataSource.query(sql, [id, scope.ids]);
    if (!row) throw new NotFoundException('Imtihon topilmadi.');
    return row.id as number;
  }

  async startOnDevice(assignmentId: number, scope: FilialScope) { return this.start(await this.deviceEmployee('assignment', assignmentId, scope), assignmentId); }
  async devicePaper(attemptId: number, scope: FilialScope) { return this.getPaper(await this.deviceEmployee('attempt', attemptId, scope), attemptId); }
  async deviceSubmit(attemptId: number, scope: FilialScope, answers: Record<string, number | string>) { return this.submit(await this.deviceEmployee('attempt', attemptId, scope), attemptId, answers); }
  async deviceRecording(attemptId: number, questionId: number, scope: FilialScope, file: Express.Multer.File | undefined, durationSec?: unknown) {
    return this.saveRecording(await this.deviceEmployee('attempt', attemptId, scope), attemptId, questionId, file, durationSec);
  }

  /** HR: xodimning doimiy imtihon kirish kodi va paroli (xodim kartasida). Yö‘q bö‘lsa beradi; `reset` parolni yangilaydi. */
  async employeeAccess(employeeId: number, scope: FilialScope, reset = false) {
    const find = () => this.dataSource.query(
      `SELECT e.exam_code AS code, e.exam_password_enc AS enc FROM employees e WHERE e.id = $1 AND ${this.scopeSql(scope, '$2')}`, [employeeId, scope.ids]);
    let [row] = await find();
    if (!row) throw new NotFoundException('Xodim topilmadi.');
    if (!row.code) { await issueEmployeeCredentials(this.dataSource, [employeeId]); [row] = await find(); }
    else if (reset) { await issueEmployeeCredentials(this.dataSource, [employeeId], true); [row] = await find(); }
    return { code: row.code as string, password: decryptPassword(row.enc) ?? '' };
  }

  private lockedError(ms: number) {
    const seconds = Math.max(1, Math.ceil(ms / 1000));
    return new HttpException({ statusCode: HttpStatus.TOO_MANY_REQUESTS, message: `Ko‘p marta xato kiritildi. ${Math.ceil(seconds / 60)} daqiqadan keyin urinib kö‘ring.`, retryAfterSec: seconds }, HttpStatus.TOO_MANY_REQUESTS);
  }

  /** Xodimning tayinlangan, hali topşirilmagan imtihonlari (planşet ro‘yxati). */
  private async kioskExamList(employeeId: number) {
    await this.markMissed();
    const rows = await this.dataSource.query(
      `SELECT a.id, a.status, p.title, p.subject, p.duration_min AS "durationMin", a.attempt_id AS "attemptId", ${SESSION_COLS}
       FROM hr_exam_assignments a JOIN exam_papers p ON p.id = a.paper_id ${SESSION_JOIN}
       WHERE a.employee_id = $1 AND a.status IN ('pending', 'started') ORDER BY a.created_at`, [employeeId]);
    return rows.map(withPlace);
  }

  /** Xodim planşetda o‘z kodi va paroli bilan kiradi (o‘quvchi kabineti kabi): ochiq sahifa, urinishlar cheklangan. */
  async kioskLogin(rawCode: string, password: string) {
    const code = String(rawCode ?? '').trim().toUpperCase();
    const lock = this.loginFailures.get(code);
    if (lock && lock.until > Date.now() && lock.count >= LOGIN_MAX_FAILURES) throw this.lockedError(lock.until - Date.now());
    const [row] = await this.dataSource.query(
      `SELECT e.id, e.exam_password_hash AS "passwordHash", ${FULL_NAME} AS "fullName" FROM employees e
       WHERE upper(e.exam_code) = $1 AND e.status IN ('active', 'probation')`, [code]);
    const ok = Boolean(row?.passwordHash) && (await bcrypt.compare(String(password ?? ''), row.passwordHash));
    if (!ok) {
      const previous = this.loginFailures.get(code);
      const count = (previous && previous.until > Date.now() ? previous.count : 0) + 1;
      this.loginFailures.set(code, { count, until: Date.now() + LOGIN_LOCK_MS });
      if (count >= LOGIN_MAX_FAILURES) throw this.lockedError(LOGIN_LOCK_MS);
      throw new BadRequestException('Kod yoki parol notö‘g‘ri.');
    }
    this.loginFailures.delete(code);
    const token = randomBytes(24).toString('base64url');
    await this.dataSource.query(`UPDATE employees SET kiosk_token_hash = $2, kiosk_token_at = now() WHERE id = $1`, [row.id, sha256(token)]);
    return { token, fullName: row.fullName as string, exams: await this.kioskExamList(row.id) };
  }

  /** Planşet sessiyasi: token xodimga bog‘langan va 12 soat amal qiladi. */
  private async kioskEmployee(token: string | undefined): Promise<number> {
    if (!token) throw new UnauthorizedException('Qaytadan kiring.');
    const [row] = await this.dataSource.query(
      `SELECT id FROM employees WHERE kiosk_token_hash = $1 AND kiosk_token_at > now() - make_interval(hours => $2::int) AND status IN ('active', 'probation')`, [sha256(token), KIOSK_TOKEN_HOURS]);
    if (!row) throw new UnauthorizedException('Sessiya tugagan. Qaytadan kiring.');
    return row.id as number;
  }

  async kioskExams(token: string | undefined) { return this.kioskExamList(await this.kioskEmployee(token)); }
  async kioskLogout(token: string | undefined) {
    const id = await this.kioskEmployee(token);
    await this.dataSource.query(`UPDATE employees SET kiosk_token_hash = NULL WHERE id = $1`, [id]);
    return { ok: true };
  }
  async kioskStart(token: string | undefined, assignmentId: number) { return this.start(await this.kioskEmployee(token), assignmentId); }
  async kioskPaper(token: string | undefined, attemptId: number) { return this.getPaper(await this.kioskEmployee(token), attemptId); }
  async kioskSubmit(token: string | undefined, attemptId: number, answers: Record<string, number | string>) { return this.submit(await this.kioskEmployee(token), attemptId, answers); }
  async kioskRecording(token: string | undefined, attemptId: number, questionId: number, file: Express.Multer.File | undefined, durationSec?: unknown) {
    return this.saveRecording(await this.kioskEmployee(token), attemptId, questionId, file, durationSec);
  }

  /** Xodimning o'z imtihonlari (Mini App bosh sahifasi). */
  async mine(employeeId: number) {
    await this.markMissed();
    const rows = await this.dataSource.query(
      `SELECT a.id, a.status, p.title, p.subject, p.duration_min AS "durationMin", a.attempt_id AS "attemptId",
              t.status AS "attemptStatus", t.score, t.max_score AS "maxScore", t.needs_grading AS "needsGrading", ${SESSION_COLS}
       FROM hr_exam_assignments a JOIN exam_papers p ON p.id = a.paper_id LEFT JOIN hr_exam_attempts t ON t.id = a.attempt_id ${SESSION_JOIN}
       WHERE a.employee_id = $1 AND a.status <> 'cancelled' AND (a.status IN ('pending', 'started') OR a.created_at > now() - interval '30 days')
       ORDER BY (a.status IN ('pending', 'started')) DESC, a.created_at DESC LIMIT 20`, [employeeId]);
    return rows.map(withLevel).map(withPlace);
  }

  async start(employeeId: number, assignmentId: number) {
    const [assignment] = await this.dataSource.query(
      `SELECT id, status, paper_id AS "paperId", attempt_id AS "attemptId" FROM hr_exam_assignments WHERE id = $1 AND employee_id = $2`, [assignmentId, employeeId]);
    if (!assignment || assignment.status === 'cancelled') throw new NotFoundException('Imtihon topilmadi.');
    if (assignment.status === 'done') throw new ConflictException('Bu imtihon allaqaçon topşirilgan.');
    if (assignment.status === 'missed') throw new ConflictException('Imtihon vaqti tugagan: siz kirmadingiz.');
    if (assignment.status === 'started' && assignment.attemptId) return { attemptId: assignment.attemptId as number };
    const [session] = await this.dataSource.query(
      `SELECT s.starts_at AS "startsAt", s.ends_at AS "endsAt" FROM hr_exam_assignments a JOIN hr_exam_sessions s ON s.id = a.session_id WHERE a.id = $1`, [assignmentId]);
    if (session) {
      const state = windowState(new Date(), new Date(session.startsAt), new Date(session.endsAt));
      if (state === 'early') throw new BadRequestException(`Imtihon ${windowLabel(new Date(session.startsAt), new Date(session.endsAt))} oralig‘ida oçiladi.`);
      if (state === 'closed') { await this.markMissed(); throw new ConflictException('Imtihon vaqti tugagan: siz kirmadingiz.'); }
    }
    const paper = (await this.papers.getWithSpeakingAudio(assignment.paperId)) as SourcePaper & { status: string };
    if (paper.status !== 'published') throw new BadRequestException('Varaq naşr qilinmagan.');
    const reason = unsupportedReason(paper);
    if (reason) throw new BadRequestException(reason);
    const snapshot = buildSnapshot(paper);
    return this.dataSource.transaction(async (manager) => {
      const [lock] = await manager.query(`SELECT status FROM hr_exam_assignments WHERE id = $1 FOR UPDATE`, [assignmentId]);
      if (lock.status !== 'pending') throw new ConflictException('Imtihon allaqaçon boşlangan.');
      const attemptId = await this.createAttempt(manager, employeeId, paper, snapshot, false, session ? new Date(session.endsAt) : null);
      await manager.query(`UPDATE hr_exam_assignments SET status = 'started', attempt_id = $2 WHERE id = $1`, [assignmentId, attemptId]);
      return { attemptId };
    });
  }

  private async createAttempt(manager: EntityManager, employeeId: number, paper: SourcePaper, snapshot: PaperSnapshot, practice: boolean, windowEnd: Date | null = null): Promise<number> {
    const deadline = attemptDeadline(new Date(), paper.durationMin, windowEnd);
    const [attempt] = await manager.query(
      `INSERT INTO hr_exam_attempts (employee_id, paper_id, title, subject, snapshot, deadline_at, practice)
       VALUES ($1, $2, $3, $4, $5, $6::timestamptz, $7) RETURNING id`,
      [employeeId, paper.id, paper.title.slice(0, 200), paper.subject, JSON.stringify(snapshot), deadline, practice]);
    const order = snapshot.sections.flatMap((section) => shuffleOrder(section.questions.map((q) => q.id), attempt.id * 7919 + section.id));
    await manager.query(`UPDATE hr_exam_attempts SET question_order = $2 WHERE id = $1`, [attempt.id, JSON.stringify(order)]);
    return attempt.id as number;
  }

  /** Xodim dars beradigan fanlar: o'z guruhlari, hisobidagi fan va lavozimning fani. Fan imtihonlari faqat shu fanlar bo'yicha chiqadi. */
  async employeeSubjects(employeeId: number): Promise<string[]> {
    const rows = await this.dataSource.query(
      `SELECT DISTINCT s AS subject FROM (
         SELECT g.subject AS s FROM groups g JOIN employees e ON e.user_id = g.teacher_user_id WHERE e.id = $1 AND g.is_active
         UNION SELECT u.subject FROM employees e JOIN users u ON u.id = e.user_id WHERE e.id = $1
       ) x WHERE s IS NOT NULL AND btrim(s) <> ''`, [employeeId]);
    return rows.map((row: { subject: string }) => row.subject.trim());
  }

  /** Mashq: xodim mavjud varaqlarni istalgan vaqt ishlaydi. Rasmiy natijaga kirmaydi, lekin varaq "ishlangan" hisoblanadi. */
  async practiceList(employeeId: number) {
    const mine = (await this.employeeSubjects(employeeId)).map((subject) => subject.toLowerCase());
    const papers = (await this.papersForAssign()).filter((p) => !p.unsupported && mine.includes(p.subject.toLowerCase()));
    const stats = await this.dataSource.query(
      `SELECT paper_id AS "paperId", count(*)::int AS tries, max(CASE WHEN max_score > 0 THEN score / max_score END) AS best
       FROM hr_exam_attempts WHERE employee_id = $1 AND status = 'submitted' GROUP BY paper_id`, [employeeId]);
    const byPaper = new Map<number, { tries: number; best: number | null }>(stats.map((r: { paperId: number; tries: number; best: string | null }) => [r.paperId, { tries: r.tries, best: r.best === null ? null : Math.round(Number(r.best) * 100) }]));
    return papers.map((p) => ({ ...p, tries: byPaper.get(p.id)?.tries ?? 0, best: byPaper.get(p.id)?.best ?? null }));
  }

  async startPractice(employeeId: number, paperId: number) {
    const [open] = await this.dataSource.query(
      `SELECT id FROM hr_exam_attempts WHERE employee_id = $1 AND paper_id = $2 AND practice AND status = 'in_progress' AND (deadline_at IS NULL OR deadline_at > now()) ORDER BY id DESC LIMIT 1`, [employeeId, paperId]);
    if (open) return { attemptId: open.id as number };
    const paper = (await this.papers.getWithSpeakingAudio(paperId)) as SourcePaper & { status: string; audience?: string };
    if (paper.status !== 'published') throw new NotFoundException('Varaq topilmadi.');
    const mine = (await this.employeeSubjects(employeeId)).map((subject) => subject.toLowerCase());
    if (!mine.includes(String((paper as { subject?: string }).subject ?? '').toLowerCase())) throw new NotFoundException('Varaq topilmadi.');
    const reason = unsupportedReason(paper);
    if (reason) throw new BadRequestException(reason);
    const snapshot = buildSnapshot(paper);
    return this.dataSource.transaction(async (manager) => ({ attemptId: await this.createAttempt(manager, employeeId, paper, snapshot, true) }));
  }

  /** Fan bo'yicha nashr qilingan varaqlar soni (imtihon boshlashda fan tanlanadi, varaq emas). */
  async subjectsForAssign() {
    const usable = (await this.papersForAssign()).filter((p) => !p.unsupported);
    const bySubject = new Map<string, number>();
    for (const p of usable) bySubject.set(p.subject, (bySubject.get(p.subject) ?? 0) + 1);
    return [...bySubject.entries()].map(([subject, papers]) => ({ subject, papers })).sort((a, b) => a.subject.localeCompare(b.subject));
  }

  /**
   * Imtihon boshlash: har xodimga fan bo'yicha nashr qilingan varaqlardan tasodifiy biri tushadi.
   * Xodim avval ishlagan (imtihon yoki mashq) varaq tushmaydi; hammasi ishlangan bo'lsa eng eskisi qaytadi.
   */
  /** Guruh bo'yicha xodimlar (filial doirasida, faol yoki sinovdagi). */
  private async targetEmployees(scope: FilialScope, subject: string, target: ExamTarget): Promise<number[]> {
    const filter: Record<ExamTarget['kind'], string> = {
      // Fan o'qituvchilari: shu fandan faol guruhi bor yoki hisobida shu fan yozilgan xodimlar.
      subject: `(EXISTS (SELECT 1 FROM groups g WHERE g.teacher_user_id = e.user_id AND g.is_active AND lower(btrim(g.subject)) = lower(btrim($2)))
                 OR EXISTS (SELECT 1 FROM users u WHERE u.id = e.user_id AND lower(btrim(u.subject)) = lower(btrim($2))))`,
      department: `e.department_id = $2::int`,
      probation: `e.status = 'probation'`,
      all: `true`,
    };
    if (target.kind === 'department' && !target.departmentId) throw new BadRequestException('Bölimni tanlang.');
    // Faqat ishlatiladigan parametr yuboriladi: Postgres ishlatilmagan parametr turini aniqlay olmaydi.
    const extra = target.kind === 'subject' ? [subject] : target.kind === 'department' ? [target.departmentId] : [];
    const rows = await this.dataSource.query(
      `SELECT e.id FROM employees e WHERE e.status IN ('active', 'probation') AND ${this.scopeSql(scope, '$1')} AND ${filter[target.kind]}`,
      [scope.ids, ...extra]);
    return rows.map((row: { id: number }) => row.id);
  }

  /** Imtihon seansi: vaqt oralig'i va joy. Offline imtihonda filial shart. */
  private async createSession(userId: number, subject: string, schedule: ExamSchedule) {
    const { startsAt, endsAt } = parseWindow(schedule.date, schedule.from, schedule.to);
    let filialName: string | null = null;
    if (schedule.mode === 'offline') {
      if (!schedule.filialId) throw new BadRequestException('Offline imtihon uçun filialni tanlang.');
      const [filial] = await this.dataSource.query(`SELECT name FROM filials WHERE id = $1`, [schedule.filialId]);
      if (!filial) throw new NotFoundException('Filial topilmadi.');
      filialName = filial.name;
    }
    const room = schedule.mode === 'offline' ? schedule.room?.trim() || null : null;
    const [row] = await this.dataSource.query(
      `INSERT INTO hr_exam_sessions (subject, starts_at, ends_at, mode, filial_id, room, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [subject, startsAt, endsAt, schedule.mode, schedule.mode === 'offline' ? schedule.filialId : null, room, userId]);
    return { id: row.id as number, text: examNoticeText(subject, startsAt, endsAt, placeLabel(schedule.mode, filialName, room)) };
  }

  async assignRandom(userId: number, scope: FilialScope, subject: string, employeeIds: number[], target?: ExamTarget, schedule?: ExamSchedule) {
    const papers = (await this.papersForAssign()).filter((p) => p.subject === subject && !p.unsupported);
    if (papers.length === 0) throw new BadRequestException('Bu fan bo‘yiça nashr qilingan va topşirish mumkin bo‘lgan varaq yöq.');
    let ids: number[];
    if (target) {
      ids = await this.targetEmployees(scope, subject, target);
      if (ids.length === 0) throw new BadRequestException('Tanlangan guruhda faol xodim yöq.');
    } else {
      if (!employeeIds.length) throw new BadRequestException('Xodimlarni tanlang.');
      const allowed = await this.dataSource.query(
        `SELECT e.id FROM employees e WHERE e.id = ANY($1::int[]) AND e.status IN ('active', 'probation') AND ${this.scopeSql(scope, '$2')}`, [employeeIds, scope.ids]);
      if (allowed.length !== new Set(employeeIds).size) throw new NotFoundException('Xodim topilmadi yoki faol emas.');
      ids = (allowed as { id: number }[]).map((r) => r.id);
    }
    const session = schedule ? await this.createSession(userId, subject, schedule) : null;
    const seen: { employeeId: number; paperId: number; last: string }[] = await this.dataSource.query(
      `SELECT employee_id AS "employeeId", paper_id AS "paperId", max(COALESCE(submitted_at, started_at))::text AS last
       FROM hr_exam_attempts WHERE employee_id = ANY($1::int[]) AND paper_id = ANY($2::int[]) GROUP BY employee_id, paper_id`, [ids, papers.map((p) => p.id)]);
    const waiting: { employeeId: number }[] = await this.dataSource.query(
      `SELECT DISTINCT a.employee_id AS "employeeId" FROM hr_exam_assignments a JOIN exam_papers p ON p.id = a.paper_id
       WHERE a.employee_id = ANY($1::int[]) AND p.subject = $2 AND a.status IN ('pending', 'started')`, [ids, subject]);
    const busy = new Set(waiting.map((r) => r.employeeId));
    let created = 0; let repeated = 0;
    for (const id of ids) {
      if (busy.has(id)) continue;
      const mine = seen.filter((s) => s.employeeId === id);
      const done = new Set(mine.map((s) => s.paperId));
      const fresh = papers.filter((p) => !done.has(p.id));
      let chosen = fresh[Math.floor(Math.random() * fresh.length)];
      if (!chosen) {
        const oldest = [...mine].sort((a, b) => a.last.localeCompare(b.last))[0];
        chosen = papers.find((p) => p.id === oldest.paperId)!;
        repeated += 1;
      }
      const inserted = returnedRows(await this.dataSource.query(
        `INSERT INTO hr_exam_assignments (employee_id, paper_id, assigned_by, session_id) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING id`,
        [id, chosen.id, userId, session?.id ?? null]));
      if (inserted.length) { created += 1; await issueEmployeeCredentials(this.dataSource, [id]); void this.notify.toEmployees([id], session?.text ?? examAssignedText(chosen.title)); }
    }
    // Hech kimga tushmagan seans keraksiz.
    if (session && created === 0) await this.dataSource.query(`DELETE FROM hr_exam_sessions WHERE id = $1`, [session.id]);
    return { created, skipped: ids.length - created, repeated, total: ids.length };
  }

  /** Natijalar paneli: rasmiy (mashq emas) topşirilgan fan imtihonlari. */
  async results(scope: FilialScope, subject: string | undefined, query: string | undefined) {
    const rows = await this.dataSource.query(
      `SELECT t.id, t.employee_id AS "employeeId", ${FULL_NAME} AS "employeeName", f.name AS "filialName", t.subject, t.title, t.score, t.max_score AS "maxScore",
              t.needs_grading AS "needsGrading", t.submitted_at AS "submittedAt"
       FROM hr_exam_attempts t JOIN employees e ON e.id = t.employee_id LEFT JOIN filials f ON f.id = e.filial_id
       WHERE t.status = 'submitted' AND NOT t.practice AND ${this.scopeSql(scope, '$1')}
         AND ($2::text IS NULL OR t.subject = $2) AND ($3::text IS NULL OR ${FULL_NAME} ILIKE '%' || $3 || '%')
       ORDER BY t.submitted_at DESC LIMIT 300`, [scope.ids, subject || null, query?.trim() || null]);
    const items = rows.map(withLevel) as (typeof rows[number] & { level: ExamLevel | null })[];
    const finished = items.filter((r) => !r.needsGrading && Number(r.maxScore) > 0);
    const average = finished.length ? Math.round(finished.reduce((n, r) => n + (Number(r.score) / Number(r.maxScore)) * 100, 0) / finished.length) : null;
    return { items, summary: { total: items.length, graded: finished.length, pending: items.length - finished.length, averagePercent: average } };
  }

  /** Varaq xodimga javob kalitisiz beriladi (o'quvchi imtihoni bilan bir xil shakl). */
  /**
   * Reyting: rasmiy (mashq emas) baholangan imtihonlar foizi o'rtachasi; kirmagan imtihon 0% hisoblanadi.
   * `employeeId` berilsa, faqat o'sha xodim qatori (o'rni filial doirasidagi hamma orasida).
   */
  async rating(scope: FilialScope, employeeId?: number) {
    await this.markMissed();
    const rows: Array<{ employeeId: number; name: string; filialName: string | null; positionName: string | null; percents: number[] | null; missed: number }> = await this.dataSource.query(
      `SELECT e.id AS "employeeId", ${FULL_NAME} AS name, f.name AS "filialName", p.name AS "positionName",
              (SELECT array_agg(round(t.score * 100.0 / t.max_score)::int) FROM hr_exam_attempts t
                WHERE t.employee_id = e.id AND t.status = 'submitted' AND NOT t.practice AND NOT t.needs_grading AND t.max_score > 0) AS percents,
              (SELECT count(*)::int FROM hr_exam_assignments a WHERE a.employee_id = e.id AND a.status = 'missed') AS missed
         FROM employees e LEFT JOIN filials f ON f.id = e.filial_id LEFT JOIN hr_positions p ON p.id = e.position_id
        WHERE e.status IN ('active', 'probation') AND ${this.scopeSql(scope, '$1')}`, [scope.ids]);
    const byId = new Map(rows.map((row) => [row.employeeId, row]));
    const ranked = rankEmployees(rows.map((row) => ({ employeeId: row.employeeId, percents: [...(row.percents ?? []), ...Array(row.missed).fill(0)] })))
      .map((row) => { const info = byId.get(row.employeeId)!; return { ...row, name: info.name, filialName: info.filialName, positionName: info.positionName, missed: info.missed }; });
    if (employeeId !== undefined) return { item: ranked.find((row) => row.employeeId === employeeId) ?? null, of: ranked.length };
    return { items: ranked, of: ranked.length };
  }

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
        `SELECT status, snapshot, practice, (deadline_at IS NOT NULL AND now() > deadline_at) AS late FROM hr_exam_attempts WHERE id = $1 AND employee_id = $2 FOR UPDATE`, [attemptId, employeeId]);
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
      if (attempt.practice) {
        /** Mashq: yozma va og'zaki qismlar baholanmaydi, faqat avtomatik tekshiriladigan qism hisoblanadi. */
        const openPoints = openQuestions(snapshot).reduce((n, o) => n + Number(o.question.points ?? 0), 0);
        const autoMax = Math.max(0, result.maxScore - openPoints);
        await manager.query(
          `UPDATE hr_exam_attempts SET status = 'submitted', answers = $2, score = $3, max_score = $4, section_scores = $5, ended = $6, submitted_at = now(), needs_grading = false WHERE id = $1`,
          [attemptId, JSON.stringify(answers), result.score, autoMax, JSON.stringify(result.sections), attempt.late ? 'time' : 'completed']);
        return { saved: true, practice: true, score: result.score, maxScore: autoMax, needsGrading: false, openCount: openQuestions(snapshot).length };
      }
      await manager.query(
        `UPDATE hr_exam_attempts SET status = 'submitted', answers = $2, score = $3, max_score = $4, section_scores = $5, ended = $6, submitted_at = now(), needs_grading = $7 WHERE id = $1`,
        [attemptId, JSON.stringify(answers), result.score, result.maxScore, JSON.stringify(result.sections), attempt.late ? 'time' : 'completed', result.pending > 0]);
      await manager.query(`UPDATE hr_exam_assignments SET status = 'done' WHERE attempt_id = $1`, [attemptId]);
      return { saved: true, score: result.score, maxScore: result.maxScore, needsGrading: result.pending > 0, openCount: openQuestions(snapshot).length };
    });
  }

  /** Baholash navbati: topshirilgan, yozma yoki og'zaki qismi baholanmagan urinishlar. */
  async gradingQueue(scope: FilialScope) {
    return this.dataSource.query(
      `SELECT t.id, ${FULL_NAME} AS "employeeName", t.title, t.subject, t.submitted_at AS "submittedAt", t.score, t.max_score AS "maxScore"
       FROM hr_exam_attempts t JOIN employees e ON e.id = t.employee_id
       WHERE t.status = 'submitted' AND t.needs_grading AND ${this.scopeSql(scope, '$1')} ORDER BY t.submitted_at LIMIT 100`, [scope.ids]);
  }

  private async scopedAttempt(id: number, scope: FilialScope) {
    const [row] = await this.dataSource.query(
      `SELECT t.id, t.status, t.title, t.snapshot, t.answers, t.manual_scores AS "manualScores", t.score, t.max_score AS "maxScore", t.needs_grading AS "needsGrading",
              t.section_scores AS "sectionScores", t.employee_id AS "employeeId", ${FULL_NAME} AS "fullName"
       FROM hr_exam_attempts t JOIN employees e ON e.id = t.employee_id WHERE t.id = $1 AND ${this.scopeSql(scope, '$2')}`, [id, scope.ids]);
    if (!row) throw new NotFoundException('Imtihon topilmadi.');
    if (row.status !== 'submitted') throw new ConflictException('Faqat topşirilgan imtihonni baholaş mumkin.');
    return row;
  }

  async gradingSheet(id: number, scope: FilialScope) {
    const row = await this.scopedAttempt(id, scope);
    const answers = (row.answers ?? {}) as SittingAnswers;
    const manual = (row.manualScores ?? {}) as ManualScores;
    const recordings = new Map<number, number | null>((await this.dataSource.query(`SELECT question_id AS "questionId", duration_sec AS "durationSec" FROM hr_exam_recordings WHERE attempt_id = $1`, [id]))
      .map((r: { questionId: number; durationSec: number | null }) => [r.questionId, r.durationSec]));
    const items = openQuestions(row.snapshot as PaperSnapshot).map(({ sectionTitle, oral, question }) => {
      const given = answers[String(question.id)];
      const text = typeof given === 'string' ? given : '';
      return {
        questionId: question.id, sectionTitle, oral, prompt: question.prompt, imageUrl: question.imageUrl ?? null, points: question.points,
        answer: oral ? '' : text, words: oral ? 0 : countWords(text), score: typeof manual[String(question.id)] === 'number' ? manual[String(question.id)] : null,
        hasRecording: oral ? recordings.has(question.id) : false, durationSec: oral ? recordings.get(question.id) ?? null : null,
      };
    });
    return { fullName: row.fullName as string, title: row.title as string, score: row.score, maxScore: row.maxScore, needsGrading: row.needsGrading as boolean, sections: row.sectionScores, items };
  }

  /** AI yozma javoblarga ball taklif qiladi (saqlanmaydi). Og'zaki javoblarni baholovchi tinglab o'zi baholaydi. */
  async suggest(id: number, scope: FilialScope) {
    const sheet = await this.gradingSheet(id, scope);
    const written = sheet.items.filter((item) => !item.oral && item.answer.trim() !== '');
    if (written.length === 0) return { suggestions: [] };
    const suggestions = await this.aiGrader.suggest(written.map(({ questionId, sectionTitle, prompt, points, answer }) => ({ questionId, sectionTitle, prompt, points, answer, speaking: false })));
    return { suggestions };
  }

  async grade(id: number, scope: FilialScope, userId: number, rawScores: unknown) {
    const result = await this.dataSource.transaction(async (manager) => {
      const [row] = await manager.query(
        `SELECT t.status, t.snapshot, t.answers, t.manual_scores AS "manualScores", t.title, t.subject, t.employee_id AS "employeeId"
         FROM hr_exam_attempts t JOIN employees e ON e.id = t.employee_id WHERE t.id = $1 AND ${this.scopeSql(scope, '$2')} FOR UPDATE OF t`, [id, scope.ids]);
      if (!row) throw new NotFoundException('Imtihon topilmadi.');
      if (row.status !== 'submitted') throw new ConflictException('Faqat topşirilgan imtihonni baholaş mumkin.');
      const snapshot = row.snapshot as PaperSnapshot;
      const parsed = parseManualScores(snapshot, rawScores);
      if ('error' in parsed) throw new BadRequestException(parsed.error);
      const merged: ManualScores = { ...((row.manualScores ?? {}) as ManualScores), ...parsed.scores };
      const scored = scoreSitting(snapshot, (row.answers ?? {}) as SittingAnswers, merged);
      await manager.query(
        `UPDATE hr_exam_attempts SET manual_scores = $2, score = $3, section_scores = $4, needs_grading = $5, graded_by = $6 WHERE id = $1`,
        [id, JSON.stringify(merged), scored.score, JSON.stringify(scored.sections), scored.pending > 0, userId]);
      return { score: scored.score, maxScore: scored.maxScore, needsGrading: scored.pending > 0, employeeId: row.employeeId as number, title: row.title as string, subject: row.subject as string };
    });
    const level = result.needsGrading ? null : examLevel(result.subject, result.score, result.maxScore);
    if (!result.needsGrading) void this.notify.toEmployees([result.employeeId], examResultText(result.title, result.score, result.maxScore, level));
    return { score: result.score, maxScore: result.maxScore, needsGrading: result.needsGrading, level };
  }

  async recordingFile(id: number, questionId: number, scope: FilialScope) {
    await this.scopedAttempt(id, scope);
    const [row] = await this.dataSource.query(`SELECT file_name AS "fileName", mime FROM hr_exam_recordings WHERE attempt_id = $1 AND question_id = $2`, [id, questionId]);
    if (!row || row.fileName !== row.fileName.replace(/[^\w.-]/g, '')) throw new NotFoundException('Yozuv topilmadi.');
    return { path: join(RECORDINGS_DIR, row.fileName as string), mime: row.mime as string };
  }

  /** Xodim kartasi: shu xodimning fan imtihonlari natijalari. */
  async employeeExams(employeeId: number, scope: FilialScope) {
    const rows = await this.dataSource.query(
      `SELECT t.id, t.title, t.subject, t.status, t.submitted_at AS "submittedAt", t.score, t.max_score AS "maxScore", t.needs_grading AS "needsGrading", t.section_scores AS "sectionScores", t.snapshot
       FROM hr_exam_attempts t JOIN employees e ON e.id = t.employee_id WHERE t.employee_id = $1 AND t.status = 'submitted' AND NOT t.practice AND ${this.scopeSql(scope, '$2')} ORDER BY t.submitted_at DESC LIMIT 30`, [employeeId, scope.ids]);
    return rows.map((r: { snapshot: PaperSnapshot; sectionScores: { sectionId: number; score: number; max: number }[] } & Record<string, unknown>) => {
      const titles = new Map(r.snapshot.sections.map((s) => [s.id, { title: s.title, skill: s.skill }]));
      const { snapshot: _unused, ...rest } = r;
      void _unused;
      return { ...withLevel(rest as { subject?: unknown; score?: unknown; maxScore?: unknown; needsGrading?: unknown }), sections: (r.sectionScores ?? []).map((s) => ({ ...s, title: titles.get(s.sectionId)?.title ?? '', skill: titles.get(s.sectionId)?.skill ?? '' })) };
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
