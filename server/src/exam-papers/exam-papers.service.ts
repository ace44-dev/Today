import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { awardKpi } from '../kpi/kpi-rules.js';
import { ElevenLabsService } from '../speaking/elevenlabs.service.js';
import { GeminiSpeechService } from '../speaking/gemini-speech.service.js';
import { UploadsService } from '../uploads/uploads.service.js';
import { DataSource, type EntityManager } from 'typeorm';
import { cleanSubjectName } from './exam-subjects.js';
import { ExamSubjectsService } from './exam-subjects.service.js';
import { PAPER_FORMATS, isPaperFormat, formatAllowsSubject } from './exam-formats.js';
import { formatIndexList, parseIndexList } from './answer-rules.js';

export const PAPER_KINDS = ['mock', 'midterm', 'final', 'other'] as const;
export const SKILLS = ['general', 'listening', 'reading', 'writing', 'speaking'] as const;
const Q_KINDS = ['mcq', 'short', 'open', 'multi'] as const;
const STATUSES = ['draft', 'published', 'archived'] as const;

export type PaperQuestionInput = { kind?: string; prompt?: string; options?: string[] | null; correctIndex?: number | null; answer?: string | null; points?: number; needsReview?: boolean; confidence?: number | null; sourcePage?: number | null; imageUrl?: string | null };
export type PaperSectionInput = { skill?: string; title?: string; instructions?: string; passage?: string; audioUrl?: string | null; durationMin?: number | null; questions?: PaperQuestionInput[] };
export type PaperAudience = 'student' | 'staff';
export type PaperInput = { audience?: PaperAudience; kind?: string; format?: string | null; title?: string; subject?: string; description?: string; durationMin?: number | null; passPercent?: number | null; sections?: PaperSectionInput[] };

/** Xodim imtihonidan o'tish foizi: 1–100 yoki bo'sh (jarima yozilmaydi). */
export const passPercentOf = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 100) throw new BadRequestException("O'tish foizi 1 dan 100 gacha butun son bo'lsin.");
  return n;
};

const oneOf = <T extends string>(list: readonly T[], value: unknown, label: string): T => {
  if (typeof value === 'string' && (list as readonly string[]).includes(value)) return value as T;
  throw new BadRequestException(`${label} notöğri.`);
};
const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

/**
 * Qo'lda yozilgan yoki JSON dagi matn uzun bo'lsa, jimgina qirqmaymiz: muallif nima yo'qolganini bilmay qoladi.
 * PDF import (AI) esa yumshoq rejimda ishlaydi: bitta uzun savol butun importni to'xtatmasin.
 */
function field(value: unknown, max: number, label: string, lenient: boolean): string {
  const clean = typeof value === 'string' ? value.trim() : '';
  if (clean.length <= max) return clean;
  if (lenient) return clean.slice(0, max);
  throw new BadRequestException(`${label} ${max} belgidan oşmasligi kerak (hozir ${clean.length} ta).`);
}

/** Audio faqat o'zimiz yuklagan fayl: `/uploads/<nom>.mp3|m4a|ogg|wav`. */
export function safeAudioUrl(value: unknown): string | null {
  return typeof value === 'string' && /^\/uploads\/[\w-]+\.(mp3|m4a|ogg|wav)$/.test(value) ? value : null;
}
const minutes = (value: unknown) => {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 600) throw new BadRequestException('Davomiylik 1–600 daqiqa bölişi kerak.');
  return n;
};

type NormalQuestion = { kind: (typeof Q_KINDS)[number]; prompt: string; options: string[] | null; correctIndex: number | null; answer: string | null; points: number; needsReview: boolean; confidence: number | null; sourcePage: number | null; imageUrl: string | null };

/** Faqat o'zimiz yuklagan rasm: `/uploads/<nom>.jpg|png|webp`. Boshqa yo'l (http, data:, ..) rad etiladi. */
export function safeImageUrl(value: unknown): string | null {
  return typeof value === 'string' && /^\/uploads\/[\w-]+\.(jpg|png|webp)$/.test(value) ? value : null;
}

export function normalizeQuestion(raw: PaperQuestionInput, where: string, lenient = false, draft = false): NormalQuestion {
  const base = normalizeCore(raw, where, lenient, draft);
  const confidence = typeof raw.confidence === 'number' && raw.confidence >= 0 && raw.confidence <= 1 ? raw.confidence : null;
  const page = Number(raw.sourcePage);
  return { ...base, needsReview: raw.needsReview === true, confidence, sourcePage: Number.isInteger(page) && page >= 1 && page <= 9999 ? page : null, imageUrl: safeImageUrl(raw.imageUrl) };
}

/**
 * `draft`: qoralamani saqlash. Yarim yozilgan savol (matn, variant, to'g'ri javob yo'q) ham saqlanadi, aks holda muallif
 * "Savol qo'shish" dan keyin saqlay olmaydi. To'liqlik nashr qilishda tekshiriladi (`assertPublishable`).
 */
function normalizeCore(raw: PaperQuestionInput, where: string, lenient: boolean, draft: boolean): Omit<NormalQuestion, 'needsReview' | 'confidence' | 'sourcePage' | 'imageUrl'> {
  const kind = oneOf(Q_KINDS, raw.kind ?? 'mcq', `${where}: savol turi`);
  const prompt = field(raw.prompt, 2000, `${where}: savol matni`, lenient);
  if (prompt.length < 2 && !draft) throw new BadRequestException(`${where}: savol matni kerak.`);
  const points = raw.points === undefined ? 1 : Number(raw.points);
  if (!Number.isInteger(points) || points < 1 || points > 100) throw new BadRequestException(`${where}: ball 1–100 bölişi kerak.`);
  if (kind === 'mcq' || kind === 'multi') {
    const options = (Array.isArray(raw.options) ? raw.options : []).map((o) => field(o, 400, `${where}: javob varianti`, lenient));
    if (options.length > 6 || (!draft && (options.length < 2 || options.some((o) => !o)))) throw new BadRequestException(`${where}: 2–6 ta böş bölmagan javob varianti kerak.`);
    if (kind === 'multi') {
      // Bir nechta to'g'ri variant: indekslar `answer` da "0,2" ko'rinishida saqlanadi (DB o'zgarmaydi).
      const list = parseIndexList(raw.answer) ?? [];
      const inRange = list.filter((i) => i < options.length);
      if (inRange.length !== list.length || inRange.length < 2) {
        if (!draft) throw new BadRequestException(`${where}: kamida 2 ta töğri variantni belgilang.`);
        return { kind, prompt, options, correctIndex: null, answer: inRange.length ? formatIndexList(inRange) : null, points };
      }
      return { kind, prompt, options, correctIndex: null, answer: formatIndexList(inRange), points };
    }
    const unset = raw.correctIndex === null || raw.correctIndex === undefined || (raw.correctIndex as unknown) === '';
    const correct = unset ? NaN : Number(raw.correctIndex);
    if (!Number.isInteger(correct) || correct < 0 || correct >= options.length) {
      if (!draft) throw new BadRequestException(`${where}: töğri javobni belgilang.`);
      return { kind, prompt, options, correctIndex: null, answer: null, points };
    }
    return { kind, prompt, options, correctIndex: correct, answer: null, points };
  }
  if (kind === 'short') {
    const answer = field(raw.answer, 400, `${where}: töğri javob`, lenient);
    if (!answer && !draft) throw new BadRequestException(`${where}: töğri javob matni kerak.`);
    return { kind, prompt, options: null, correctIndex: null, answer, points };
  }
  return { kind, prompt, options: null, correctIndex: null, answer: null, points };
}

@Injectable()
export class ExamPapersService {
  private readonly logger = new Logger(ExamPapersService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly subjects: ExamSubjectsService,
    private readonly voice: ElevenLabsService,
    private readonly uploads: UploadsService,
    private readonly gemini: GeminiSpeechService,
  ) {}

  /**
   * Speaking savollarining AI ovozini yaratadi (har savol matni uchun bir marta). Allaqachon bor audio qayta yaratilmaydi.
   * Xato bo'lsa varaq nashri to'xtamaydi: audiosiz savol planshetda matn bilan chiqadi.
   */
  async ensureSpeakingAudio(paperId: number): Promise<{ generated: number; failed: number; skipped: boolean }> {
    if (!this.gemini.enabled && !this.voice.enabled) return { generated: 0, failed: 0, skipped: true };
    const prompts: { prompt: string }[] = await this.dataSource.query(
      `SELECT DISTINCT q.prompt FROM exam_section_questions q JOIN exam_sections s ON s.id = q.section_id
       WHERE s.paper_id = $1 AND s.skill = 'speaking' AND q.kind = 'open'
         AND NOT EXISTS (SELECT 1 FROM speaking_prompt_audio a WHERE a.prompt_hash = encode(sha256(convert_to(q.prompt, 'UTF8')), 'hex'))`, [paperId]);
    let generated = 0;
    let failed = 0;
    for (const { prompt } of prompts) {
      try {
        const { url, voiceId } = await this.synthesize(prompt);
        await this.dataSource.query(
          `INSERT INTO speaking_prompt_audio (prompt_hash, audio_url, voice_id) VALUES (encode(sha256(convert_to($1::text, 'UTF8')), 'hex'), $2, $3)
           ON CONFLICT (prompt_hash) DO NOTHING`, [prompt, url, voiceId]);
        generated += 1;
      } catch (cause) {
        failed += 1;
        this.logger.warn(`Speaking savol audiosi yaratilmadi (varaq ${paperId}): ${cause instanceof Error ? cause.message : 'noma\'lum'}`);
      }
    }
    return { generated, failed, skipped: false };
  }

  /** Avval Gemini ovozi (asosiy); u ishlamasa yoki sozlanmagan bo'lsa ElevenLabs (zaxira). */
  private async synthesize(prompt: string): Promise<{ url: string; voiceId: string }> {
    if (this.gemini.enabled) {
      try {
        return { url: await this.uploads.saveGeneratedWav(await this.gemini.speak(prompt)), voiceId: this.gemini.voiceLabel };
      } catch (cause) {
        if (!this.voice.enabled) throw cause;
        this.logger.warn(`Gemini ovozi ishlamadi, ElevenLabs zaxirasiga o'tilmoqda: ${cause instanceof Error ? cause.message : 'noma\'lum'}`);
      }
    }
    return { url: await this.uploads.saveGeneratedMp3(await this.voice.speak(prompt)), voiceId: this.voice.voiceId };
  }

  async list(filter: { kind?: string; subject?: string; status?: string; format?: string; audience?: PaperAudience | 'all' }) {
    const params: unknown[] = [];
    const where: string[] = [];
    if (filter.audience !== 'all') { params.push(filter.audience === 'staff' ? 'staff' : 'student'); where.push(`p.audience = $1`); }
    if (filter.kind && (PAPER_KINDS as readonly string[]).includes(filter.kind)) { params.push(filter.kind); where.push(`p.kind = $${params.length}`); }
    const formats = (filter.format ?? '').split(',').map((f) => f.trim()).filter(isPaperFormat);
    if (formats.length) { params.push(formats); where.push(`p.format = ANY($${params.length})`); }
    if (filter.subject) { params.push(filter.subject); where.push(`p.subject = $${params.length}`); }
    if (filter.status && (STATUSES as readonly string[]).includes(filter.status)) { params.push(filter.status); where.push(`p.status = $${params.length}`); }
    return this.dataSource.query(
      `SELECT p.id, p.audience, p.kind, p.format, p.title, p.subject, p.description, p.duration_min AS "durationMin", p.status,
              p.import_status AS "importStatus", p.import_progress AS "importProgress", p.import_error AS "importError",
              COUNT(q.id) FILTER (WHERE q.needs_review)::int AS "reviewCount",
              p.created_at AS "createdAt", p.updated_at AS "updatedAt", u.full_name AS "authorName",
              COUNT(DISTINCT s.id)::int AS sections, COUNT(q.id)::int AS questions,
              COALESCE(SUM(q.points), 0)::int AS points,
              COALESCE(ARRAY_AGG(DISTINCT s.skill) FILTER (WHERE s.id IS NOT NULL), '{}') AS skills
       FROM exam_papers p
       LEFT JOIN users u ON u.id = p.created_by
       LEFT JOIN exam_sections s ON s.paper_id = p.id
       LEFT JOIN exam_section_questions q ON q.section_id = s.id
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       GROUP BY p.id, u.full_name
       ORDER BY p.updated_at DESC`,
      params,
    );
  }

  async get(id: number) {
    const [paper] = await this.dataSource.query(
      `SELECT id, audience, kind, format, title, subject, description, duration_min AS "durationMin", pass_percent AS "passPercent", status,
              import_status AS "importStatus", import_progress AS "importProgress", import_error AS "importError", source_name AS "sourceName",
              created_at AS "createdAt", updated_at AS "updatedAt"
       FROM exam_papers WHERE id = $1`, [id]);
    if (!paper) throw new NotFoundException('Imtihon varaği topilmadi.');
    const sections = await this.dataSource.query(
      `SELECT id, position, skill, title, instructions, passage, audio_url AS "audioUrl", duration_min AS "durationMin"
       FROM exam_sections WHERE paper_id = $1 ORDER BY position`, [id]);
    const questions = sections.length
      ? await this.dataSource.query(
        `SELECT q.id, q.section_id AS "sectionId", q.position, q.kind, q.prompt, q.options, q.correct_index AS "correctIndex", q.answer, q.points,
                q.needs_review AS "needsReview", q.confidence, q.source_page AS "sourcePage", q.image_url AS "imageUrl", a.audio_url AS "audioUrl"
         FROM exam_section_questions q
         LEFT JOIN speaking_prompt_audio a ON a.prompt_hash = encode(sha256(convert_to(q.prompt, 'UTF8')), 'hex')
         WHERE q.section_id = ANY($1) ORDER BY q.position`, [sections.map((s: { id: number }) => s.id)])
      : [];
    return { ...paper, sections: sections.map((s: { id: number }) => ({ ...s, questions: questions.filter((q: { sectionId: number }) => q.sectionId === s.id) })) };
  }

  /** Imtihon tayinlashdan oldin: Speaking savollarining ovozi yetishmasa yaratib, varaqni audio bilan qaytaradi. */
  async getWithSpeakingAudio(id: number) {
    let paper = await this.get(id);
    const missing = paper.sections.some((s: { skill: string; questions: { kind: string; audioUrl?: string | null }[] }) =>
      s.skill === 'speaking' && s.questions.some((q) => q.kind === 'open' && !q.audioUrl));
    if (missing && (await this.ensureSpeakingAudio(id)).generated > 0) paper = await this.get(id);
    return paper;
  }

  async create(input: PaperInput, userId: number) {
    const rows = await this.dataSource.transaction(async (m) => this.insertPaper(m, input, userId, 'draft', true));
    return this.get(rows);
  }

  async replace(id: number, input: PaperInput) {
    await this.mustExist(id);
    const [state] = await this.dataSource.query(`SELECT import_status AS s, status FROM exam_papers WHERE id = $1`, [id]);
    // Nashr qilingan varaq to'liq bo'lishi shart; qoralama va arxivdagi varaq yarim yozilgan holda ham saqlanadi.
    const draft = state?.status !== 'published';
    if (state?.s === 'processing') throw new BadRequestException('PDF hali qayta işlanmoqda. Tugaşini kuting.');
    await this.dataSource.transaction(async (m) => {
      const meta = await this.meta(input);
      await m.query(
        `UPDATE exam_papers SET kind = $2, title = $3, subject = $4, description = $5, duration_min = $6,
                format = CASE WHEN $7::boolean THEN $8 ELSE format END,
                pass_percent = CASE WHEN $9::boolean THEN $10 ELSE pass_percent END, updated_at = now() WHERE id = $1`,
        [id, meta.kind, meta.title, meta.subject, meta.description, meta.durationMin, 'format' in input, meta.format, 'passPercent' in input, meta.passPercent]);
      await m.query(`DELETE FROM exam_sections WHERE paper_id = $1`, [id]);
      await this.insertSections(m, id, input.sections ?? [], 0, false, draft);
    });
    return this.get(id);
  }

  async setStatus(id: number, status: unknown) {
    const next = oneOf(STATUSES, status, 'Holat');
    const paper = await this.get(id);
    if (next === 'published') {
      if (!paper.sections.length) throw new BadRequestException('Naşr qiliş uçun kamida bitta bölim kerak.');
      const empty = paper.sections.find((s: { questions: unknown[] }) => s.questions.length === 0);
      if (empty) throw new BadRequestException(`“${empty.title || empty.skill}” bölimida savol yöq.`);
      if (paper.importStatus === 'processing') throw new BadRequestException('PDF hali qayta işlanmoqda. Tugaşini kuting.');
      const unchecked = paper.sections.reduce((n: number, s: { questions: { needsReview?: boolean }[] }) => n + s.questions.filter((q) => q.needsReview).length, 0);
      if (unchecked > 0) throw new BadRequestException(`${unchecked} ta savol tekşirilmagan (sariq belgili). Har birini körib çiqib «Tasdiqlaş» ni bosing.`);
      // Qoralama yarim yozilgan bo'lishi mumkin: nashr qilishdan oldin har savolni to'liq qoida bo'yicha tekshiramiz.
      for (const [si, section] of paper.sections.entries()) {
        for (const [qi, question] of section.questions.entries()) normalizeQuestion(question, `${si + 1}-bölim, ${qi + 1}-savol`);
      }
      const noAudio = paper.sections.find((s: { skill: string; audioUrl: string | null }) => s.skill === 'listening' && !s.audioUrl);
      if (noAudio) throw new BadRequestException('Listening bölimiga audio fayl yuklang.');
    }
    await this.dataSource.query(`UPDATE exam_papers SET status = $2, updated_at = now() WHERE id = $1`, [id, next]);
    if (next === 'published') {
      // Fon rejimda: savol ovozini yaratish nashrni kutdirmaydi (har savol ~1-2 soniya).
      void this.ensureSpeakingAudio(id).catch(() => undefined);
      const [owner] = await this.dataSource.query(`SELECT created_by AS "createdBy", title FROM exam_papers WHERE id = $1`, [id]);
      if (owner?.createdBy) {
        await awardKpi(this.dataSource, { userId: owner.createdBy, ruleKey: 'paper_published', refType: 'paper', refId: id, label: `Varaq: ${owner.title}` });
      }
    }
    return this.get(id);
  }

  async duplicate(id: number, userId: number) {
    const source = await this.get(id);
    const newId = await this.dataSource.transaction(async (m) =>
      this.insertPaper(m, { ...source, title: `${source.title} (nusxa)` }, userId, 'draft', true));
    return this.get(newId);
  }

  async remove(id: number) {
    // TypeORM (pg) DELETE ... RETURNING uchun [qatorlar, soni] qaytaradi.
    const result = await this.dataSource.query(`DELETE FROM exam_papers WHERE id = $1 RETURNING id`, [id]);
    const rows: unknown[] = Array.isArray(result[0]) ? result[0] : result;
    if (!rows.length) throw new NotFoundException('Imtihon varaği topilmadi.');
    return { ok: true };
  }

  /** JSON: bitta varaq yoki `{ papers: [...] }` / massiv. Har biri alohida qoralama sifatida saqlanadi. */
  async importJson(buffer: Buffer, userId: number, audience: PaperAudience = 'student') {
    let data: unknown;
    try { data = JSON.parse(buffer.toString('utf8').replace(/^﻿/, '')); } catch { throw new BadRequestException('JSON fayl notöğri formatda.'); }
    const list = Array.isArray(data) ? data : Array.isArray((data as { papers?: unknown[] })?.papers) ? (data as { papers: unknown[] }).papers : [data];
    const created: number[] = [];
    const errors: string[] = [];
    for (const [index, item] of list.entries()) {
      try {
        const id = await this.dataSource.transaction(async (m) => this.insertPaper(m, { ...(item as PaperInput), audience }, userId, 'draft'));
        created.push(id);
      } catch (cause) {
        errors.push(`${index + 1}-varaq: ${cause instanceof Error ? cause.message : 'xato'}`);
      }
    }
    return { created: created.length, failed: errors.length, errors: errors.slice(0, 20), ids: created };
  }

  /** PDF import uchun bo'sh qoralama varaq (holat: processing). */
  async createImportShell(input: PaperInput, userId: number, sourceName: string): Promise<number> {
    const meta = await this.meta(input, true);
    const [row] = await this.dataSource.query(
      `INSERT INTO exam_papers (kind, title, subject, description, duration_min, status, created_by, import_status, import_progress, source_name, format, audience)
       VALUES ($1, $2, $3, $4, $5, 'draft', $6, 'processing', 'Boshlanmoqda…', $7, $8, $9) RETURNING id`,
      [meta.kind, meta.title, meta.subject, `PDF dan AI yordamida yuklandi: ${sourceName}`, meta.durationMin, userId, sourceName.slice(0, 255), meta.format, input.audience === 'staff' ? 'staff' : 'student']);
    return row.id;
  }

  async setImportState(id: number, state: { status?: 'processing' | 'done' | 'failed'; progress?: string | null; error?: string | null }) {
    await this.dataSource.query(
      `UPDATE exam_papers SET import_status = COALESCE($2, import_status), import_progress = $3, import_error = $4, updated_at = now() WHERE id = $1`,
      [id, state.status ?? null, state.progress ?? null, state.error ?? null]);
  }

  /** Server qayta ishga tushganda yarim qolgan importlarni "xato" deb belgilaydi. */
  async failStaleImports() {
    await this.dataSource.query(
      `UPDATE exam_papers SET import_status = 'failed', import_progress = NULL, import_error = 'Server qayta ishga tushdi. PDF ni qayta yuklang.' WHERE import_status = 'processing'`);
  }

  /** Varaq kimga mo'ljallangani; topilmasa 404. */
  async audienceOf(id: number): Promise<PaperAudience> {
    const [row] = await this.dataSource.query(`SELECT audience FROM exam_papers WHERE id = $1`, [id]);
    if (!row) throw new NotFoundException('Imtihon varaği topilmadi.');
    return row.audience === 'staff' ? 'staff' : 'student';
  }

  private async mustExist(id: number) {
    const rows = await this.dataSource.query(`SELECT 1 FROM exam_papers WHERE id = $1`, [id]);
    if (!rows.length) throw new NotFoundException('Imtihon varaği topilmadi.');
  }

  private async meta(input: PaperInput, lenient = false) {
    const title = field(input.title, 160, 'Imtihon nomi', lenient);
    const known = await this.subjects.find(text(input.subject, 100));
    const subject = known?.name ?? cleanSubjectName(text(input.subject, 100));
    if (title.length < 2) throw new BadRequestException('Imtihon nomini kiriting.');
    if (subject.length < 2) throw new BadRequestException('Fanni kiriting.');
    if (input.format !== undefined && input.format !== null && input.format !== '' && !isPaperFormat(input.format)) {
      throw new BadRequestException(`Varaq formati notöğri. Mumkin: ${PAPER_FORMATS.join(', ')}.`);
    }
    const format = isPaperFormat(input.format) ? input.format : null;
    if (format && (!known || !formatAllowsSubject(format, known))) throw new BadRequestException(`“${subject}” fani uçun bu imtihon formati yöq.`);
    return { kind: oneOf(PAPER_KINDS, input.kind, 'Imtihon turi'), format, title, subject, description: field(input.description, 2000, 'Tavsif', lenient), durationMin: minutes(input.durationMin), passPercent: passPercentOf(input.passPercent) };
  }

  private async insertPaper(m: EntityManager, input: PaperInput, userId: number, status: string, draft = false): Promise<number> {
    const meta = await this.meta(input);
    const [row] = await m.query(
      `INSERT INTO exam_papers (kind, title, subject, description, duration_min, status, created_by, format, audience, pass_percent)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
      [meta.kind, meta.title, meta.subject, meta.description, meta.durationMin, status, userId, meta.format, input.audience === 'staff' ? 'staff' : 'student', meta.passPercent]);
    await this.insertSections(m, row.id, input.sections ?? [], 0, false, draft);
    return row.id;
  }

  /** Mavjud bo'limlarning oxiriga yangilarini qo'shadi (PDF import uchun). */
  async appendSections(paperId: number, sections: PaperSectionInput[]) {
    await this.dataSource.transaction(async (m) => {
      const [{ n }] = await m.query(`SELECT COUNT(*)::int AS n FROM exam_sections WHERE paper_id = $1`, [paperId]);
      await this.insertSections(m, paperId, sections, n, true);
    });
  }

  private async insertSections(m: EntityManager, paperId: number, sections: PaperSectionInput[], offset = 0, lenient = false, draft = false) {
    if (offset + sections.length > 20) throw new BadRequestException('Bir varaqda 20 tadan ortiq bölim bölmaydi.');
    for (const [si, section] of sections.entries()) {
      const where = `${si + 1}-bölim`;
      const skill = oneOf(SKILLS, section.skill ?? 'general', `${where}: skill`);
      const questions = (section.questions ?? []).map((q, qi) => normalizeQuestion(q, `${where}, ${qi + 1}-savol`, lenient, draft));
      if (questions.length > 150) throw new BadRequestException(`${where}: 150 tadan ortiq savol bölmaydi.`);
      if ((skill === 'writing' || skill === 'speaking') && questions.some((q) => q.kind !== 'open')) {
        throw new BadRequestException(`${where}: ${skill} bölimida faqat oçiq topşiriq böladi (examiner qölda baholaydi).`);
      }
      const audio = safeAudioUrl(section.audioUrl);
      const [row] = await m.query(
        `INSERT INTO exam_sections (paper_id, position, skill, title, instructions, passage, audio_url, duration_min)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [paperId, offset + si, skill, field(section.title, 160, `${where}: bölim nomi`, lenient), field(section.instructions, 2000, `${where}: körsatma`, lenient), field(section.passage, 20000, `${where}: matn`, lenient), audio, minutes(section.durationMin)]);
      for (const [qi, q] of questions.entries()) {
        await m.query(
          `INSERT INTO exam_section_questions (section_id, position, kind, prompt, options, correct_index, answer, points, needs_review, confidence, source_page, image_url)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
          [row.id, qi, q.kind, q.prompt, q.options ? JSON.stringify(q.options) : null, q.correctIndex, q.answer, q.points, q.needsReview, q.confidence, q.sourcePage, q.imageUrl]);
      }
    }
  }
}
