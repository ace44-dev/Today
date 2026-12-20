import { ExamAiGraderService } from './exam-ai-grader.service.js';
import { SpeakingRecordingsService } from './speaking-recordings.service.js';
import { writeFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { BadRequestException, ConflictException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { DataSource, type EntityManager } from 'typeorm';
import { returnedRows } from '../common/returned-rows.js';
import { ExamPapersService } from '../exam-papers/exam-papers.service.js';
import { TABLET_ONLINE_SECONDS } from '../exam-tablets/exam-tablets.service.js';
import { recordEntranceResult } from '../students/entrance-result.js';
import { decryptPassword } from '../students/password-vault.js';
import { issueSittingCredentials } from './sitting-credentials.js';
import { MAX_OPEN_ANSWER, pickPaperId, type PaperCandidate, buildSnapshot, isOralSection, countWords, entranceBreakdown, entranceLevel, openQuestions, waitText, parseManualScores, scoreSitting, shuffleOrder, unsupportedReason, type ManualScores, type PaperSnapshot, type SittingAnswers, type SourcePaper } from './exam-event-logic.js';

export class CreateExamEventDto {
  /** Berilmasa varaq guruh fani bo'yicha nashr qilinganlardan tasodifiy tanlanadi (imtihonchi varaq tanlamaydi). */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  paperId?: number;

  /** Faqat tasodifiy tanlashda: shu turdagi varaqlardan (mock, midterm, final). */
  @IsOptional() @IsString() @MaxLength(12)
  kind?: string;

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

export class StartEntranceDto {
  @Type(() => Number) @IsInt() @Min(1)
  paperId: number;

  @IsUUID()
  studentId: string;
}

export class GradeSittingDto {
  @IsObject()
  scores: Record<string, unknown>;
}

export class SubmitSittingDto {
  @IsObject()
  answers: Record<string, unknown>;
}

/** O'quvchi planshetda o'z kodi va paroli bilan kiradi (o'quvchi ilovasidagi bilan bir xil). */
export class TabletStudentLoginDto {
  @IsString() @MinLength(3) @MaxLength(20)
  accessCode: string;

  @IsString() @MinLength(1) @MaxLength(100)
  password: string;
}

/** To'liq ekrandan chiqish: shu paytgacha yozilgan javoblar ham yuboriladi (chiqarilsa, shular topshiriladi). */
export class ViolationDto {
  @IsOptional() @IsObject()
  answers?: Record<string, unknown>;
}

/** Shuncha ogohlantirishdan keyin o'quvchi imtihondan chiqariladi. */
export const MAX_VIOLATIONS = 3;
const LOGIN_MAX_FAILURES = 6;
const LOGIN_LOCK_MS = 5 * 60 * 1000;

/** 429: klient `retryAfterSec` dan jonli taymer chizadi. */
function loginLocked(ms: number) {
  const seconds = Math.max(1, Math.ceil(ms / 1000));
  return new HttpException(
    { statusCode: HttpStatus.TOO_MANY_REQUESTS, message: `Ko'p marta xato kiritildi. ${waitText(ms)}dan keyin urinib köring.`, retryAfterSec: seconds },
    HttpStatus.TOO_MANY_REQUESTS,
  );
}

const sameSubject = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const SITTING_COLUMNS = `s.id, s.student_id AS "studentId", i.full_name AS "fullName", i.phone1 AS phone, s.status, s.score, s.max_score AS "maxScore",
  s.ended, s.violations, s.tablet_id AS "tabletId", s.started_at AS "startedAt", s.deadline_at AS "deadlineAt", s.submitted_at AS "submittedAt", s.needs_grading AS "needsGrading",
  s.login_code AS "loginCode", s.password_enc AS "passwordEnc"`;

@Injectable()
export class ExamEventsService {
  /** Noto'g'ri kod/parol urinishlari (xotirada): ketma-ket ko'p xatoda kod vaqtincha qulflanadi. */
  private readonly loginFailures = new Map<string, { count: number; until: number }>();

  constructor(
    private readonly dataSource: DataSource,
    private readonly papers: ExamPapersService,
    private readonly aiGrader: ExamAiGraderService,
    private readonly recordings: SpeakingRecordingsService,
  ) {}

  async createEvent(dto: CreateExamEventDto, userId: number, scope: FilialScope) {
    // Imtihon o'tadigan filial: guruh boshqa filialniki bo'lishi mumkin (o'quvchilar imtihonga shu filialga keladi).
    const filialId = writeFilial(scope);
    if (Number.isNaN(Date.parse(`${dto.examDate}T00:00:00Z`))) throw new BadRequestException('Sana notöğri.');
    const loadGroup = async () => {
      const [found] = await this.dataSource.query(`SELECT id, name, subject FROM groups WHERE id = $1`, [dto.groupId]);
      if (!found) throw new NotFoundException('Guruh topilmadi.');
      return found as { id: number; name: string; subject: string };
    };
    let group = dto.paperId === undefined ? await loadGroup() : null;
    const paperId = dto.paperId ?? (await this.pickRandomPaper(group!, dto.kind));
    const paper = (await this.papers.getWithSpeakingAudio(paperId)) as SourcePaper & { status: string };
    if (paper.status !== 'published') throw new BadRequestException('Varaq naşr qilinmagan. Avval muallif uni naşr qilsin.');
    const reason = unsupportedReason(paper);
    if (reason) throw new BadRequestException(reason);
    if ((paper as { format?: string | null }).format === 'entrance') throw new BadRequestException('Bu qabul varağı: u guruhga emas, abituriyentga imtihonçi panelidan beriladi.');
    group ??= await loadGroup();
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
        `INSERT INTO exam_events (paper_id, group_id, title, kind, subject, exam_date, time_limit_min, paper_snapshot, created_by, filial_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
        [paper.id, dto.groupId, paper.title, paper.kind, paper.subject, dto.examDate, timeLimit, JSON.stringify(snapshot), userId, filialId]);
      await manager.query(
        `INSERT INTO exam_sittings (event_id, student_id) SELECT $1, student_id FROM group_members WHERE group_id = $2`, [event.id, dto.groupId]);
      const created = (await manager.query(`SELECT id FROM exam_sittings WHERE event_id = $1`, [event.id])) as { id: number }[];
      await issueSittingCredentials(manager, created.map((row) => row.id));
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
      format: (paper as { format?: string | null }).format ?? null,
      unsupported: unsupportedReason(paper),
    }));
  }

  /**
   * Guruh uchun tasodifiy varaq: shu fan bo'yicha nashr qilingan, qo'llab-quvvatlanadigan (qabul bo'lmagan) varaqlardan.
   * Guruh ilgari topshirmagan varaqlar ustun, shuning uchun bir guruhga bir xil varaq qayta tushmaydi.
   */
  private async pickRandomPaper(group: { id: number; subject: string }, kind?: string): Promise<number> {
    const rows: { id: number; subject: string }[] = await this.dataSource.query(
      `SELECT id, subject FROM exam_papers WHERE status = 'published' AND format IS DISTINCT FROM 'entrance' AND ($1::text IS NULL OR kind = $1)`,
      [kind || null]);
    const sameFan = rows.filter((row) => sameSubject(row.subject, group.subject));
    const usage: { paper_id: number; uses: number; last: string }[] = await this.dataSource.query(
      `SELECT paper_id, count(*)::int AS uses, max(exam_date)::text AS last FROM exam_events WHERE group_id = $1 GROUP BY paper_id`, [group.id]);
    const usedBy = new Map(usage.map((row) => [row.paper_id, row]));
    const usable: PaperCandidate[] = [];
    for (const row of sameFan) {
      if (unsupportedReason((await this.papers.get(row.id)) as SourcePaper)) continue;
      const used = usedBy.get(row.id);
      usable.push({ id: row.id, uses: used?.uses ?? 0, lastUsed: used?.last ?? null });
    }
    const chosen = pickPaperId(usable);
    if (chosen === null) throw new BadRequestException(`“${group.subject}” fani bo'yicha tayyor nashr qilingan varaq yöq. Savol tuzuvçi varaq naşr qilişi kerak.`);
    return chosen;
  }

  /** Imtihon tayinlanadigan faol guruhlar (filial nomi bilan: imtihonçi avval filial, keyin guruh tanlaydi). */
  groupsForExam() {
    return this.dataSource.query(
      `SELECT g.id, g.name, g.subject, g.filial_id AS "filialId", f.name AS "filialName", count(m.student_id)::int AS members
       FROM groups g JOIN filials f ON f.id = g.filial_id LEFT JOIN group_members m ON m.group_id = g.id
       WHERE g.is_active GROUP BY g.id, f.name ORDER BY f.name, g.name`);
  }

  async listEvents(date: string | undefined, scope: FilialScope) {
    const params: unknown[] = [scope.ids];
    let where = 'WHERE e.filial_id = ANY($1::int[])';
    if (date) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new BadRequestException('Sana YYYY-MM-DD körinişida bölişi kerak.');
      params.push(date);
      where += ' AND e.exam_date = $2';
    }
    return this.dataSource.query(
      `SELECT e.id, e.title, e.kind, e.subject, e.exam_date::text AS "examDate", e.time_limit_min AS "timeLimitMin", e.status,
              g.id AS "groupId", COALESCE(g.name, 'Qabul imtihoni') AS "groupName", e.entrance,
              count(s.id)::int AS total,
              count(*) FILTER (WHERE s.status = 'waiting')::int AS waiting,
              count(*) FILTER (WHERE s.status = 'in_progress')::int AS "inProgress",
              count(*) FILTER (WHERE s.status = 'submitted')::int AS submitted,
              count(*) FILTER (WHERE s.status = 'absent')::int AS absent,
              count(*) FILTER (WHERE s.needs_grading)::int AS ungraded,
              round(avg(s.score * 100.0 / NULLIF(s.max_score, 0)) FILTER (WHERE s.status = 'submitted'))::int AS "avgPercent"
       FROM exam_events e LEFT JOIN groups g ON g.id = e.group_id LEFT JOIN exam_sittings s ON s.event_id = e.id
       ${where} GROUP BY e.id, g.id ORDER BY e.exam_date DESC, e.id DESC LIMIT 100`, params);
  }

  async getEvent(id: number) {
    const [event] = await this.dataSource.query(
      `SELECT e.id, e.title, e.kind, e.subject, e.exam_date::text AS "examDate", e.time_limit_min AS "timeLimitMin", e.status,
              g.id AS "groupId", COALESCE(g.name, 'Qabul imtihoni') AS "groupName", e.entrance,
              (SELECT COALESCE(sum((q->>'points')::int), 0)::int FROM jsonb_array_elements(e.paper_snapshot->'sections') sec,
                      jsonb_array_elements(sec->'questions') q) AS "maxScore",
              EXISTS (SELECT 1 FROM jsonb_array_elements(e.paper_snapshot->'sections') sec, jsonb_array_elements(sec->'questions') q
                      WHERE q->>'kind' = 'open') AS "hasOpen"
       FROM exam_events e LEFT JOIN groups g ON g.id = e.group_id WHERE e.id = $1`, [id]);
    if (!event) throw new NotFoundException('Imtihon topilmadi.');
    // Login-paroli yo'q ochiq guruh imtihoni (eski yozuvlar): yetishmaganlariga beriladi.
    if (event.status === 'open' && !event.entrance) {
      const missing = (await this.dataSource.query(`SELECT id FROM exam_sittings WHERE event_id = $1 AND login_code IS NULL`, [id])) as { id: number }[];
      if (missing.length) await issueSittingCredentials(this.dataSource, missing.map((row) => row.id));
    }
    const rows = await this.dataSource.query(
      `SELECT ${SITTING_COLUMNS} FROM exam_sittings s JOIN student_intakes i ON i.id = s.student_id WHERE s.event_id = $1 ORDER BY i.full_name`, [id]);
    const sittings = (rows as (Record<string, unknown> & { passwordEnc?: string | null })[]).map(({ passwordEnc, ...rest }) => ({ ...rest, loginPassword: decryptPassword(passwordEnc) }));
    return { ...event, sittings };
  }

  /** Yopishda kutayotganlar "kelmadi" bo'ladi; testda o'tirganlar bo'lsa yopib bo'lmaydi. */
  async closeEvent(id: number) {
    return this.dataSource.transaction(async (manager) => {
      const [event] = await manager.query(`SELECT status FROM exam_events WHERE id = $1 FOR UPDATE`, [id]);
      if (!event) throw new NotFoundException('Imtihon topilmadi.');
      const [busy] = await manager.query(`SELECT 1 FROM exam_sittings WHERE event_id = $1 AND status = 'in_progress' LIMIT 1`, [id]);
      if (busy) throw new ConflictException('Testda ötirgan öquvçilar bor. Avval ular topşirsin yoki bekor qiling.');
      // Kirgan-u boshlamagan o'quvchining plansheti ham bo'shaydi.
      await manager.query(
        `UPDATE exam_tablets SET student_id = NULL, student_name = NULL, subject = NULL, mode = NULL, cefr = NULL, phase = NULL, started_at = NULL, sitting_id = NULL
         WHERE sitting_id IN (SELECT id FROM exam_sittings WHERE event_id = $1 AND status = 'waiting')`, [id]);
      await manager.query(`UPDATE exam_sittings SET status = 'absent', tablet_id = NULL WHERE event_id = $1 AND status = 'waiting'`, [id]);
      await manager.query(`UPDATE exam_events SET status = 'closed' WHERE id = $1`, [id]);
      return { ok: true };
    });
  }

  /** O'quvchini tasodifiy bo'sh, yoniq planshetga qo'yadi va test boshlanadi. */
  async startSitting(id: number) {
    return this.dataSource.transaction(async (manager) => {
      const [sitting] = await manager.query(
        `SELECT s.id, s.status, s.student_id AS "studentId", i.full_name AS "fullName", e.status AS "eventStatus", e.title,
                e.time_limit_min AS "timeLimitMin", e.paper_snapshot AS snapshot, e.filial_id AS "filialId", e.entrance
         FROM exam_sittings s JOIN exam_events e ON e.id = s.event_id JOIN student_intakes i ON i.id = s.student_id
         WHERE s.id = $1 FOR UPDATE OF s`, [id]);
      if (!sitting) throw new NotFoundException('Topşiriş yozuvi topilmadi.');
      if (sitting.eventStatus !== 'open') throw new ConflictException('Imtihon yopilgan.');
      if (sitting.status !== 'waiting') throw new ConflictException('Bu öquvçi allaqaçon boşlagan yoki topşirgan.');
      const [onTablet] = await manager.query(`SELECT id FROM exam_tablets WHERE student_id = $1`, [sitting.studentId]);
      if (onTablet) throw new ConflictException('Bu öquvçi allaqaçon planşetda test topşiryapti.');
      const free = await manager.query(
        `SELECT id FROM exam_tablets WHERE student_id IS NULL AND filial_id = $1 AND kind = $2 AND last_seen > now() - make_interval(secs => ${TABLET_ONLINE_SECONDS})
         ORDER BY random() LIMIT 1 FOR UPDATE SKIP LOCKED`, [sitting.filialId, sitting.entrance ? 'qabul' : 'imtihon']);
      if (!free[0]) throw new ConflictException(sitting.entrance ? 'Qabul planşeti böş emas. Planşet sahifasi oçiq va kutiş rejimida ekanini tekşiring.' : 'Imtihon planşeti böş emas. Planşet sahifasi oçiq va kutiş rejimida ekanini tekşiring.');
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
    // Speaking: AI ovozi savolni o'qiydi, o'quvchi javobini planshetda yozib oladi. `recorded` — qayta yuklashda holatni tiklash uchun.
    const recorded = new Set<number>((await this.dataSource.query(`SELECT question_id AS "questionId" FROM exam_speaking_recordings WHERE sitting_id = $1`, [id]))
      .map((r: { questionId: number }) => r.questionId));
    const sections = snapshot.sections.map((section) => ({
      id: section.id, skill: section.skill, title: section.title, instructions: section.instructions, passage: section.passage, audioUrl: section.audioUrl ?? null,
      questions: [...section.questions].sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0))
        .map((q) => ({
          id: q.id, kind: q.kind, prompt: q.prompt, options: q.options, points: q.points, imageUrl: q.imageUrl ?? null,
          ...(isOralSection(section) ? { audioUrl: q.audioUrl ?? null, recorded: recorded.has(q.id) } : {}),
        })),
    }));
    return { sittingId: row.id, studentName: row.fullName, title: row.title, subject: row.subject, timeLimitMin: row.timeLimitMin, remainingSec: row.remainingSec, sections };
  }

  /** Javoblarni qabul qiladi va hisoblaydi. Muddatdan keyin kelsa ham qabul qilinadi (`ended = time`). */
  async submit(id: number, dto: SubmitSittingDto, forcedEnd?: 'kicked') {
    let needsAi = false;
    const outcome = await this.dataSource.transaction(async (manager) => {
      const [sitting] = await manager.query(
        `SELECT s.status, s.student_id AS "studentId", (s.deadline_at IS NOT NULL AND now() > s.deadline_at) AS late, e.paper_snapshot AS snapshot, e.entrance, e.subject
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
      const ended = forcedEnd ?? (sitting.late ? 'time' : 'completed');
      // Yozma javob ham, Speaking ham (yozuvi bo'lsa) AI baholaydi; imtihonchi baribir tasdiqlaydi.
      needsAi = result.pending > 0 && openQuestions(snapshot).length > 0;
      await manager.query(
        `UPDATE exam_sittings SET status = 'submitted', answers = $2, score = $3, max_score = $4, section_scores = $5,
                ended = $6, submitted_at = now(), needs_grading = $7, ai_status = $8 WHERE id = $1`,
        [id, JSON.stringify(answers), result.score, result.maxScore, JSON.stringify(result.sections), ended, result.pending > 0, needsAi ? 'pending' : null]);
      await manager.query(`UPDATE exam_tablets SET phase = 'done' WHERE sitting_id = $1`, [id]);
      if (sitting.entrance) await this.finishEntrance(manager, sitting.studentId, sitting.subject, snapshot, answers, {});
      return { saved: true, score: result.score, maxScore: result.maxScore, ended };
    });
    // Topshirish tranzaksiyasi yopilgach: AI baholash fon rejimda, o'quvchini kutdirmaydi.
    if (needsAi) this.enqueueAi(id);
    return outcome;
  }

  private readonly aiQueue: number[] = [];
  private aiRunning = 0;

  /** Bir vaqtda eng ko'pi bilan 3 ta AI baholash: ko'p o'quvchi birdan topshirsa ham AI xizmatini bosmaydi. */
  private enqueueAi(id: number) {
    this.aiQueue.push(id);
    this.pumpAi();
  }

  private pumpAi() {
    while (this.aiRunning < 3 && this.aiQueue.length > 0) {
      const next = this.aiQueue.shift() as number;
      this.aiRunning += 1;
      void this.autoGrade(next).finally(() => { this.aiRunning -= 1; this.pumpAi(); });
    }
  }

  /** AI ballarini `ai_scores` ga yozadi. `manual_scores` va yakuniy ball o'zgarmaydi: imtihonchi tasdiqlaydi. */
  async autoGrade(id: number) {
    try {
      const { suggestions } = await this.suggestGrades(id);
      const scores = Object.fromEntries(suggestions.map((item) => [String(item.questionId), { score: item.score, comment: item.comment }]));
      const ok = suggestions.length === 0 || suggestions.some((item) => item.score !== null);
      await this.dataSource.query(
        `UPDATE exam_sittings SET ai_scores = $2, ai_status = $3, ai_graded_at = now() WHERE id = $1 AND status = 'submitted'`,
        [id, JSON.stringify(scores), ok ? 'done' : 'failed']);
    } catch (cause) {
      await this.dataSource.query(`UPDATE exam_sittings SET ai_status = 'failed', ai_graded_at = now() WHERE id = $1`, [id]).catch(() => undefined);
    }
  }

  /** Imtihonchi baholashi uchun: topshirilgan ochiq (yozma) javoblar, so'z soni va qo'yilgan ballar. */
  async getSittingAnswers(id: number) {
    const [row] = await this.dataSource.query(
      `SELECT s.status, s.answers, s.manual_scores AS "manualScores", s.score, s.max_score AS "maxScore", s.needs_grading AS "needsGrading", s.ai_scores AS "aiScores", s.ai_status AS "aiStatus", i.full_name AS "fullName", e.title,
              e.paper_snapshot AS snapshot
       FROM exam_sittings s JOIN exam_events e ON e.id = s.event_id JOIN student_intakes i ON i.id = s.student_id WHERE s.id = $1`, [id]);
    if (!row) throw new NotFoundException('Topşiriş yozuvi topilmadi.');
    if (row.status !== 'submitted') throw new ConflictException('Faqat topşirilgan imtihonni baholaş mumkin.');
    const answers = (row.answers ?? {}) as SittingAnswers;
    const manual = (row.manualScores ?? {}) as ManualScores;
    const ai = (row.aiScores ?? {}) as Record<string, { score: number | null; comment: string }>;
    // Speaking: o'quvchi ovozi matnga o'girilgan bo'lsa, o'sha matn "javob" sifatida chiqadi.
    const spoken = new Map<number, { transcript: string | null; status: 'pending' | 'done' | 'failed'; durationSec: number | null }>(
      (await this.dataSource.query(`SELECT question_id AS "questionId", transcript, transcript_status AS status, duration_sec AS "durationSec" FROM exam_speaking_recordings WHERE sitting_id = $1`, [id]))
        .map((r: { questionId: number; transcript: string | null; status: 'pending' | 'done' | 'failed'; durationSec: number | null }) => [r.questionId, { transcript: r.transcript, status: r.status, durationSec: r.durationSec }]));
    const items = openQuestions(row.snapshot as PaperSnapshot).map(({ sectionTitle, oral, question }) => {
      const given = answers[String(question.id)];
      const recording = oral ? spoken.get(question.id) : undefined;
      const text = oral ? (recording?.transcript ?? '') : typeof given === 'string' ? given : '';
      return { questionId: question.id, sectionTitle, oral, prompt: question.prompt, imageUrl: question.imageUrl ?? null, points: question.points, answer: text, words: countWords(text), score: typeof manual[String(question.id)] === 'number' ? manual[String(question.id)] : null, ai: ai[String(question.id)] ?? null, hasRecording: Boolean(recording), transcriptStatus: recording?.status ?? null, durationSec: recording?.durationSec ?? null };
    });
    return { fullName: row.fullName, title: row.title, score: row.score, maxScore: row.maxScore, needsGrading: row.needsGrading, aiStatus: (row.aiStatus ?? null) as 'pending' | 'done' | 'failed' | null, items };
  }

  /** AI yozma javoblarga ball taklif qiladi (saqlanmaydi): imtihonchi ko'rib chiqib o'zi tasdiqlaydi. */
  async suggestGrades(id: number) {
    // Avval Speaking yozuvlarini matnga o'giramiz; xato bo'lsa ham yozma javoblar baholanaveradi.
    await this.recordings.transcribePending(id).catch(() => undefined);
    const sheet = await this.getSittingAnswers(id);
    // Yozma javoblar + yozuvi matnga o'girilgan Speaking javoblari. Yozuvi yo'q Speaking savolini imtihonchi og'zaki baholaydi.
    const gradable = sheet.items.filter((item) => !item.oral || item.transcriptStatus === 'done');
    if (gradable.length === 0) return { suggestions: [] };
    // Audio orqali bir chaqiruvda baholangan Speaking javoblari qayta baholanmaydi (matn bilan ikkinchi chaqiruv kerak emas).
    const fromAudio = await this.recordings.audioScores(id).catch(() => new Map<number, { score: number; comment: string }>());
    const audioDone = gradable.filter((item) => item.oral && fromAudio.has(item.questionId));
    const needText = gradable.filter((item) => !(item.oral && fromAudio.has(item.questionId)));
    const textSuggestions = needText.length === 0 ? [] : await this.aiGrader.suggest(
      needText.map(({ questionId, sectionTitle, prompt, points, answer, oral }) => ({ questionId, sectionTitle, prompt, points, answer, speaking: oral })),
    );
    const audioSuggestions = audioDone.map((item) => ({ questionId: item.questionId, score: fromAudio.get(item.questionId)!.score, comment: fromAudio.get(item.questionId)!.comment }));
    const suggestions = [...audioSuggestions, ...textSuggestions].sort((x, y) => x.questionId - y.questionId);
    return { suggestions };
  }

  /** Imtihonchi yozma javoblarga ball qo'yadi; umumiy natija avtomatik qismi bilan qayta hisoblanadi. */
  async gradeSitting(id: number, dto: GradeSittingDto) {
    return this.dataSource.transaction(async (manager) => {
      const [row] = await manager.query(
        `SELECT s.status, s.student_id AS "studentId", s.answers, s.manual_scores AS "manualScores", e.paper_snapshot AS snapshot, e.entrance, e.subject
         FROM exam_sittings s JOIN exam_events e ON e.id = s.event_id WHERE s.id = $1 FOR UPDATE OF s`, [id]);
      if (!row) throw new NotFoundException('Topşiriş yozuvi topilmadi.');
      if (row.status !== 'submitted') throw new ConflictException('Faqat topşirilgan imtihonni baholaş mumkin.');
      const snapshot = row.snapshot as PaperSnapshot;
      const parsed = parseManualScores(snapshot, dto.scores);
      if ('error' in parsed) throw new BadRequestException(parsed.error);
      const merged: ManualScores = { ...((row.manualScores ?? {}) as ManualScores), ...parsed.scores };
      const result = scoreSitting(snapshot, (row.answers ?? {}) as SittingAnswers, merged);
      await manager.query(
        `UPDATE exam_sittings SET manual_scores = $2, score = $3, section_scores = $4, needs_grading = $5 WHERE id = $1`,
        [id, JSON.stringify(merged), result.score, JSON.stringify(result.sections), result.pending > 0]);
      if (row.entrance) await this.finishEntrance(manager, row.studentId, row.subject, snapshot, (row.answers ?? {}) as SittingAnswers, merged);
      return { score: result.score, maxScore: result.maxScore, needsGrading: result.pending > 0 };
    });
  }

  /**
   * IELTS/CEFR qabul imtihoni: abituriyent guruhsiz, shu kunning shu varaq uchun umumiy "qabul imtihoni"ga qo'shiladi
   * va darrov bo'sh planshetga qo'yiladi. Natija `student_intakes.test_results` ga yoziladi (yozma qism baholangach).
   */
  async startEntrance(dto: StartEntranceDto, userId: number, scope: FilialScope) {
    const paper = (await this.papers.getWithSpeakingAudio(dto.paperId)) as SourcePaper & { status: string; format?: string | null };
    if (paper.status !== 'published') throw new BadRequestException('Varaq naşr qilinmagan.');
    if (paper.format !== 'entrance') throw new BadRequestException('Bu varaq qabul varağı emas.');
    const reason = unsupportedReason(paper);
    if (reason) throw new BadRequestException(reason);
    const [intake] = await this.dataSource.query(`SELECT id, subjects, filial_id AS "filialId" FROM student_intakes WHERE id = $1 AND filial_id = ANY($2::int[])`, [dto.studentId, scope.ids]);
    if (!intake) throw new NotFoundException('Öquvçi topilmadi.');
    if (!(intake.subjects as string[]).includes(paper.subject)) {
      throw new BadRequestException(`Öquvçi ${paper.subject} fanidan qabulga yozilmagan.`);
    }
    const snapshot = buildSnapshot(paper);
    const sittingId = await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `INSERT INTO exam_events (paper_id, group_id, entrance, title, kind, subject, exam_date, time_limit_min, paper_snapshot, created_by, filial_id)
         VALUES ($1, NULL, true, $2, $3, $4, CURRENT_DATE, $5, $6, $7, $8)
         ON CONFLICT (paper_id, exam_date, filial_id) WHERE entrance AND paper_id IS NOT NULL DO NOTHING`,
        [paper.id, paper.title, paper.kind, paper.subject, paper.durationMin, JSON.stringify(snapshot), userId, intake.filialId]);
      const [event] = await manager.query(
        `SELECT id, status FROM exam_events WHERE entrance AND paper_id = $1 AND exam_date = CURRENT_DATE AND filial_id = $2`, [paper.id, intake.filialId]);
      if (event.status !== 'open') throw new ConflictException('Bugungi qabul imtihoni yopilgan.');
      await manager.query(`INSERT INTO exam_sittings (event_id, student_id) VALUES ($1, $2) ON CONFLICT (event_id, student_id) DO NOTHING`, [event.id, dto.studentId]);
      const [sitting] = await manager.query(`SELECT id, status FROM exam_sittings WHERE event_id = $1 AND student_id = $2`, [event.id, dto.studentId]);
      if (sitting.status === 'submitted') throw new ConflictException('Bu öquvçi bugun bu imtihonni allaqaçon topşirgan.');
      return sitting.id as number;
    });
    return { sittingId, ...(await this.startSitting(sittingId)) };
  }

  /** Qabul imtihoni tugagach (yozma qism baholanib bo'lsa) natijani abituriyent yozuviga yozadi. */
  private async finishEntrance(manager: EntityManager, studentId: string, subject: string, snapshot: PaperSnapshot, answers: SittingAnswers, manual: ManualScores) {
    const result = entranceBreakdown(snapshot, answers, manual);
    if (result.pending > 0) return;
    await recordEntranceResult(manager, studentId, {
      subject, score: result.score, total: result.max, reached_level: entranceLevel(result.percent),
      completed_at: new Date().toISOString(), kind: 'skills', percent: result.percent, skills: result.skills,
    });
  }

  /**
   * O'quvchi planshetda o'z kodi va paroli bilan kiradi: bugungi ochiq imtihoni shu planshetga biriktiriladi,
   * lekin o'quvchi "Boshlash" bosmaguncha vaqt ketmaydi.
   */
  async studentLogin(tabletId: number, dto: TabletStudentLoginDto) {
    const code = dto.accessCode.trim().toUpperCase();
    const lock = this.loginFailures.get(code);
    if (lock && lock.until > Date.now() && lock.count >= LOGIN_MAX_FAILURES) {
      throw loginLocked(lock.until - Date.now());
    }
    // Kirish ikki yo'ldan: imtihon kodi (IM-...) yoki o'quvchining o'z kabinet kodi (TD-...) va paroli.
    const [login] = await this.dataSource.query(
      `SELECT s.id, s.password_hash AS "passwordHash"
       FROM exam_sittings s JOIN exam_events e ON e.id = s.event_id
       WHERE upper(s.login_code) = $1 AND e.status = 'open' AND e.exam_date = current_date AND s.status IN ('waiting', 'in_progress')
       UNION ALL
       SELECT s.id, ss.password_hash AS "passwordHash"
       FROM school_students ss
       JOIN exam_sittings s ON s.student_id = ss.intake_id
       JOIN exam_events e ON e.id = s.event_id
       WHERE upper(ss.access_code) = $1 AND ss.is_active = true AND e.status = 'open' AND e.exam_date = current_date AND s.status IN ('waiting', 'in_progress')
       LIMIT 1`, [code]);
    const ok = Boolean(login?.passwordHash) && (await bcrypt.compare(dto.password, login.passwordHash));
    if (!ok) {
      const previous = this.loginFailures.get(code);
      const count = (previous && previous.until > Date.now() ? previous.count : 0) + 1;
      this.loginFailures.set(code, { count, until: Date.now() + LOGIN_LOCK_MS });
      // Oxirgi ruxsat etilgan urinish ham xato bo'lsa, qulf shu zahoti boshlanadi.
      if (count >= LOGIN_MAX_FAILURES) throw loginLocked(LOGIN_LOCK_MS);
      throw new BadRequestException('Kod yoki parol notöğri.');
    }
    this.loginFailures.delete(code);

    return this.dataSource.transaction(async (manager) => {
      const [tablet] = await manager.query(`SELECT id, student_id AS "studentId", sitting_id AS "sittingId", filial_id AS "filialId", kind FROM exam_tablets WHERE id = $1 FOR UPDATE`, [tabletId]);
      if (!tablet) throw new NotFoundException('Planşet topilmadi.');
      const [sitting] = await manager.query(
        `SELECT s.id, s.status, s.student_id AS "studentId", s.tablet_id AS "tabletId", e.title, i.full_name AS "fullName"
         FROM exam_sittings s JOIN exam_events e ON e.id = s.event_id JOIN student_intakes i ON i.id = s.student_id
         WHERE s.id = $1 AND e.filial_id = $2 AND e.status = 'open' AND e.exam_date = current_date AND s.status IN ('waiting', 'in_progress') FOR UPDATE OF s`, [login.id, tablet.filialId]);
      if (!sitting) {
        const [other] = await manager.query(
          `SELECT f.name FROM exam_sittings s JOIN exam_events e ON e.id = s.event_id JOIN filials f ON f.id = e.filial_id
           WHERE s.id = $1 AND e.filial_id <> $2 AND e.status = 'open' AND e.exam_date = current_date`, [login.id, tablet.filialId]);
        if (other) throw new BadRequestException(`Sizning imtihoningiz ${other.name} filialida. Shu filialning planşetidan kiring.`);
        throw new NotFoundException('Bugun sizga imtihon tayinlanmagan yoki imtihon yopilgan.');
      }
      if (tablet.studentId && tablet.sittingId !== sitting.id) throw new ConflictException('Bu planşet band. Boşqa planşetga öting.');
      if (sitting.tabletId && sitting.tabletId !== tabletId && sitting.status === 'in_progress') {
        throw new ConflictException(`Siz ${sitting.tabletId}-planşetda testdasiz.`);
      }
      const [elsewhere] = await manager.query(`SELECT id FROM exam_tablets WHERE student_id = $1 AND id <> $2`, [sitting.studentId, tabletId]);
      if (elsewhere) throw new ConflictException(`Siz ${elsewhere.id}-planşetda testdasiz.`);
      await manager.query(
        `UPDATE exam_tablets SET student_id = $2, student_name = $3, subject = $4, mode = 'paper', cefr = NULL, phase = 'test',
                started_at = now(), sitting_id = $5 WHERE id = $1`,
        [tabletId, sitting.studentId, sitting.fullName, String(sitting.title).slice(0, 100), sitting.id]);
      await manager.query(`UPDATE exam_sittings SET tablet_id = $2 WHERE id = $1`, [sitting.id, tabletId]);
      return { sittingId: sitting.id as number, studentName: sitting.fullName as string };
    });
  }

  /** O'quvchi "Boshlash" bosadi: savol tartibi tuziladi va vaqt hisoblanishi boshlanadi. */
  async beginSitting(id: number) {
    return this.dataSource.transaction(async (manager) => {
      const [sitting] = await manager.query(
        `SELECT s.status, s.tablet_id AS "tabletId", e.status AS "eventStatus", e.time_limit_min AS "timeLimitMin", e.paper_snapshot AS snapshot
         FROM exam_sittings s JOIN exam_events e ON e.id = s.event_id WHERE s.id = $1 FOR UPDATE OF s`, [id]);
      if (!sitting) throw new NotFoundException('Topşiriş yozuvi topilmadi.');
      if (sitting.eventStatus !== 'open') throw new ConflictException('Imtihon yopilgan.');
      if (sitting.status === 'in_progress') return { ok: true };
      if (sitting.status !== 'waiting' || !sitting.tabletId) throw new ConflictException('Avval planşetda kod va parol bilan kiriş kerak.');
      const snapshot = sitting.snapshot as PaperSnapshot;
      const order = snapshot.sections.flatMap((section) => shuffleOrder(section.questions.map((q) => q.id), id * 7919 + section.id));
      await manager.query(
        `UPDATE exam_sittings SET status = 'in_progress', question_order = $2, started_at = now(),
                deadline_at = CASE WHEN $3::int IS NULL THEN NULL ELSE now() + make_interval(mins => $3::int) END WHERE id = $1`,
        [id, JSON.stringify(order), sitting.timeLimitMin]);
      return { ok: true };
    });
  }

  /**
   * To'liq ekrandan chiqish qayd etiladi. Uchinchisida o'quvchi imtihondan chiqariladi:
   * shu paytgacha yozgan javoblari topshiriladi (`ended = 'kicked'`).
   */
  async recordViolation(id: number, dto: ViolationDto) {
    const rows = returnedRows(await this.dataSource.query(
      `UPDATE exam_sittings SET violations = LEAST(violations + 1, ${MAX_VIOLATIONS}) WHERE id = $1 AND status = 'in_progress' RETURNING violations`, [id]));
    if (!rows[0]) throw new ConflictException('Imtihon boşlanmagan yoki tugagan.');
    const violations = Number(rows[0].violations);
    if (violations >= MAX_VIOLATIONS) {
      await this.submit(id, { answers: dto.answers ?? {} }, 'kicked');
      return { violations, kicked: true, remaining: 0 };
    }
    return { violations, kicked: false, remaining: MAX_VIOLATIONS - violations };
  }

  /** O'quvchi kartasi uchun: topshirilgan imtihonlar va natijalar. */
  async studentResults(studentId: string) {
    return this.dataSource.query(
      `SELECT s.id, e.title, e.subject, e.kind, e.exam_date::text AS "examDate", s.status, s.score, s.max_score AS "maxScore",
              s.ended, s.violations, s.needs_grading AS "needsGrading", s.section_scores AS "sectionScores"
       FROM exam_sittings s JOIN exam_events e ON e.id = s.event_id
       WHERE s.student_id = $1 AND s.status IN ('submitted', 'absent') ORDER BY e.exam_date DESC, s.id DESC LIMIT 100`, [studentId]);
  }

  private async releaseTablet(manager: EntityManager, sittingId: number) {
    await manager.query(
      `UPDATE exam_tablets SET student_id = NULL, student_name = NULL, subject = NULL, mode = NULL, cefr = NULL, phase = NULL,
              started_at = NULL, sitting_id = NULL WHERE sitting_id = $1`, [sittingId]);
  }
}
