import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { likeTerm, queryPaged, WhereBuilder, type PageParams } from '../common/pagination.js';
import { returnedRows } from '../common/returned-rows.js';
import { ExamSubjectsService } from '../exam-papers/exam-subjects.service.js';
import type { ExamQuestion } from './exam-scoring.js';
import { looksLikeQuestionText, parseQuestionText } from './question-text-import.js';
import { readPdfPages } from '../common/pdf-text.js';
import { docxToText } from '../common/document-text.js';
import { EXAM_LEVEL_COUNT, EXAM_MAX_QUESTIONS_PER_LEVEL, EXAM_MIN_QUESTIONS_PER_LEVEL, EXAM_QUESTIONS_PER_LEVEL } from './exam-scoring.js';
import type {
  CreateExamQuestionDto,
  UpdateExamQuestionDto,
} from './dto/exam.dto.js';

/** Test har darajada aynan shuncha savoldan iborat (frontend ham shunga tayanadi). */
export const QUESTIONS_PER_LEVEL = EXAM_QUESTIONS_PER_LEVEL;

const QUESTION_SELECT = `
  SELECT id, subject, level, topic, prompt, answer, options, correct_index AS "correctIndex",
         is_active AS "isActive", created_at AS "createdAt"
  FROM exam_questions`;

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

@Injectable()
export class ExamService {
  constructor(private readonly dataSource: DataSource, private readonly subjectList: ExamSubjectsService) {}

  /** Fanlar va har bir daraja bo'yicha faol savollar soni. */
  async subjects() {
    const rows: { subject: string; level: number; count: number }[] =
      await this.dataSource.query(
        `SELECT subject, level,
                COUNT(*) FILTER (WHERE is_active)::int AS count
         FROM exam_questions
         GROUP BY subject, level`,
      );

    // Qabulda bor har bir fan savol bo'lmasa ham ro'yxatda turadi (muallif unga savol yuklaydi).
    const bySubject = new Map<string, number[]>(
      (await this.subjectList.list()).map((row) => [row.name, Array.from({ length: EXAM_LEVEL_COUNT }, () => 0)]),
    );
    for (const row of rows) {
      const counts = bySubject.get(row.subject) ?? Array.from({ length: EXAM_LEVEL_COUNT }, () => 0);
      if (row.level >= 1 && row.level <= EXAM_LEVEL_COUNT) counts[row.level - 1] = row.count;
      bySubject.set(row.subject, counts);
    }

    const sizeRows: { subject: string; level: number; size: number }[] = await this.dataSource.query(
      `SELECT subject, level, size FROM exam_level_sizes`,
    );
    const sizesBySubject = new Map<string, number[]>();
    for (const row of sizeRows) {
      const sizes = sizesBySubject.get(row.subject) ?? Array.from({ length: EXAM_LEVEL_COUNT }, () => QUESTIONS_PER_LEVEL);
      if (row.level >= 1 && row.level <= EXAM_LEVEL_COUNT) sizes[row.level - 1] = row.size;
      sizesBySubject.set(row.subject, sizes);
    }

    return [...bySubject.entries()]
      .map(([subject, levels]) => ({
        subject,
        levels,
        sizes: sizesBySubject.get(subject) ?? Array.from({ length: EXAM_LEVEL_COUNT }, () => QUESTIONS_PER_LEVEL),
        ready: levels.every((count) => count >= EXAM_MIN_QUESTIONS_PER_LEVEL),
      }))
      .sort((a, b) => a.subject.localeCompare(b.subject, 'uz'));
  }

  /** Testga har bosqichdan nechta savol tushishi. Muallif xohlagancha belgilaydi; bankda kam bo'lsa shuncha olinadi. */
  async setSizes(subjectName: string, sizes: unknown) {
    const subject = await this.catalogSubject(subjectName);
    if (
      !Array.isArray(sizes) ||
      sizes.length !== EXAM_LEVEL_COUNT ||
      !sizes.every((value) => Number.isInteger(value) && value >= 1 && value <= EXAM_MAX_QUESTIONS_PER_LEVEL)
    ) {
      throw new BadRequestException(`Har bosqich uchun 1 dan ${EXAM_MAX_QUESTIONS_PER_LEVEL} gacha butun son kiriting.`);
    }
    await this.dataSource.transaction(async (manager) => {
      for (const [index, size] of (sizes as number[]).entries()) {
        await manager.query(
          `INSERT INTO exam_level_sizes (subject, level, size) VALUES ($1, $2, $3)
           ON CONFLICT (subject, level) DO UPDATE SET size = EXCLUDED.size`,
          [subject, index + 1, size],
        );
      }
    });
    return { subject, sizes: sizes as number[] };
  }

  /** Savol faqat kurslar katalogidagi (qabulda bor) fanga qo'shiladi; nom registrdan qat'i nazar to'g'rilanadi. */
  private async catalogSubject(value: string): Promise<string> {
    const subject = await this.subjectList.canonical(value);
    if (!(await this.subjectList.list()).some((row) => row.name === subject)) {
      throw new BadRequestException(`“${subject}” fani qabulda yöq. Faqat kurslardagi fanlarga savol qöşiladi.`);
    }
    return subject;
  }

  listQuestions(
    subject?: string,
    level?: number,
    filters: { q?: string; active?: boolean; paging?: PageParams | null } = {},
  ) {
    const where = new WhereBuilder()
      .add((p) => `subject = ${p}`, subject)
      .add((p) => `level = ${p}::int`, level)
      .add((p) => `is_active = ${p}::boolean`, filters.active)
      .add((p) => `(tt_fold(prompt) LIKE ${p} OR tt_fold(answer) LIKE ${p} OR tt_fold(topic) LIKE ${p})`, likeTerm(filters.q));
    return queryPaged(this.dataSource, {
      select: QUESTION_SELECT,
      countFrom: 'SELECT COUNT(*)::int AS n FROM exam_questions',
      where,
      orderBy: 'subject, level, is_active DESC, position, id',
      paging: filters.paging ?? null,
    });
  }

  /** `options`+`correctIndex` berilsa to'g'ri javob ulardan olinadi. */
  private resolveAnswer(dto: { answer?: string; options?: string[]; correctIndex?: number }) {
    const hasOptions = Boolean(dto.options?.length);
    const hasIndex = dto.correctIndex !== undefined;
    if (hasOptions !== hasIndex) {
      throw new BadRequestException('4 ta javob varianti va töğri javob raqami birga berilişi kerak.');
    }
    if (hasOptions) {
      const options = dto.options!.map((item) => item.trim());
      if (options.some((item) => !item)) {
        throw new BadRequestException('Javob variantlari böş bölişi mumkin emas.');
      }
      const index = dto.correctIndex!;
      if (!Number.isInteger(index) || index < 0 || index >= options.length) {
        throw new BadRequestException('Töğri javob variantlar orasida bölişi kerak.');
      }
      return { options, correctIndex: index, answer: options[index] };
    }
    if (!dto.answer?.trim()) {
      throw new BadRequestException('Töğri javob matni yoki 4 ta javob varianti kerak.');
    }
    return { options: null, correctIndex: null, answer: dto.answer.trim() };
  }

  async createQuestion(dto: CreateExamQuestionDto) {
    const subject = await this.catalogSubject(dto.subject);
    const { options, correctIndex, answer } = this.resolveAnswer(dto);
    const [{ position }] = await this.dataSource.query(
      `SELECT COALESCE(MAX(position), -1) + 1 AS position
       FROM exam_questions WHERE subject = $1 AND level = $2`,
      [subject, dto.level],
    );
    const rows = await this.dataSource.query(
      `INSERT INTO exam_questions (subject, level, position, prompt, answer, options, correct_index, topic)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [
        subject,
        dto.level,
        position,
        dto.prompt.trim(),
        answer,
        options ? JSON.stringify(options) : null,
        correctIndex,
        (dto.topic ?? '').trim(),
      ],
    );
    return this.findQuestion(rows[0].id);
  }

  async updateQuestion(id: number, dto: UpdateExamQuestionDto) {
    const current = await this.findQuestion(id);
    const resolved = this.resolveAnswer({
      answer: dto.answer ?? current.answer,
      options: dto.options ?? current.options ?? undefined,
      correctIndex: dto.correctIndex ?? current.correctIndex ?? undefined,
    });
    const updated = returnedRows(
      await this.dataSource.query(
        `UPDATE exam_questions
         SET subject = $2, level = $3, prompt = $4, answer = $5, is_active = $6,
             options = $7, correct_index = $8, topic = $9
         WHERE id = $1 RETURNING id`,
        [
          id,
          dto.subject === undefined ? current.subject : await this.catalogSubject(dto.subject),
          dto.level ?? current.level,
          dto.prompt?.trim() ?? current.prompt,
          resolved.answer,
          dto.isActive ?? current.isActive,
          resolved.options ? JSON.stringify(resolved.options) : null,
          resolved.correctIndex,
          dto.topic === undefined ? current.topic : dto.topic.trim(),
        ],
      ),
    );
    if (!updated[0]) throw new NotFoundException('Savol topilmadi.');
    return this.findQuestion(id);
  }

  async deleteQuestion(id: number) {
    const deleted = returnedRows(
      await this.dataSource.query(`DELETE FROM exam_questions WHERE id = $1 RETURNING id`, [id]),
    );
    if (!deleted[0]) throw new NotFoundException('Savol topilmadi.');
    return { deleted: true };
  }

  private async findQuestion(id: number) {
    const rows = await this.dataSource.query(`${QUESTION_SELECT} WHERE id = $1`, [id]);
    if (!rows[0]) throw new NotFoundException('Savol topilmadi.');
    return rows[0];
  }

  /**
   * Fan bo'yicha 40 savollik test tuzadi: har darajadan 10 tadan tasodifiy
   * faol savol. Variantlar saqlangan bo'lsa ulardan, bo'lmasa shu fandagi
   * boshqa javoblardan avtomatik olinadi.
   */
  async buildTest(subject: string) {
    const rows: {
      level: number;
      prompt: string;
      answer: string;
      options: string[] | null;
      correctIndex: number | null;
      topic: string;
    }[] = await this.dataSource.query(
      `SELECT level, prompt, answer, options, correct_index AS "correctIndex", topic
       FROM exam_questions
       WHERE subject = $1 AND is_active = true`,
      [subject],
    );
    if (rows.length === 0) {
      throw new NotFoundException('Bu fan böyiça savollar topilmadi.');
    }

    const sizeRows: { level: number; size: number }[] = await this.dataSource.query(
      `SELECT level, size FROM exam_level_sizes WHERE subject = $1`,
      [subject],
    );
    const sizeOf = (level: number) => sizeRows.find((row) => row.level === level)?.size ?? QUESTIONS_PER_LEVEL;
    const answerPool = [...new Set(rows.map((row) => row.answer))];
    const questions = [];

    for (const level of Array.from({ length: EXAM_LEVEL_COUNT }, (_, index) => index + 1)) {
      const atLevel = rows.filter((row) => row.level === level);
      if (atLevel.length < EXAM_MIN_QUESTIONS_PER_LEVEL) {
        throw new BadRequestException(
          `${subject}: ${level}-darajada kamida ${EXAM_MIN_QUESTIONS_PER_LEVEL} ta faol savol kerak (hozir ${atLevel.length} ta).`,
        );
      }
      for (const row of shuffle(atLevel).slice(0, sizeOf(level))) {
        let choices: string[];
        let answerIndex: number;
        if (row.options && row.options.length >= 2 && row.correctIndex !== null) {
          const marked = row.options.map((text, index) => ({
            text,
            correct: index === row.correctIndex,
          }));
          const shuffled = shuffle(marked);
          choices = shuffled.map((item) => item.text);
          answerIndex = shuffled.findIndex((item) => item.correct);
        } else {
          const distractors = shuffle(answerPool.filter((a) => a !== row.answer)).slice(0, 3);
          choices = shuffle([row.answer, ...distractors]);
          answerIndex = choices.indexOf(row.answer);
        }
        questions.push({
          level,
          prompt: row.prompt,
          choices,
          answerIndex,
          topic: row.topic,
        });
      }
    }
    return { subject, questions };
  }

  /**
   * Ochiladigan test uchun savollar to'plamini tuzadi (to'g'ri javob indeksi
   * bilan). Natija o'quvchi yozuvida saqlanadi, shunda admin bankni
   * o'zgartirsa ham, ketayotgan test o'zgarmaydi va server uni tekshira oladi.
   */
  async buildSnapshot(subject: string): Promise<ExamQuestion[]> {
    const { questions } = await this.buildTest(subject);
    return questions.map(({ prompt, choices, answerIndex, topic, level }, id) => ({
      id,
      prompt,
      choices,
      answerIndex,
      topic,
      level,
    }));
  }

  /** Fanda har to'rt darajada yetarli faol savol bormi? */
  async isSubjectReady(subject: string): Promise<boolean> {
    const found = (await this.subjects()).find((item) => item.subject === subject);
    return Boolean(found?.ready);
  }

  // ---- Fayldan savol import ----

  /**
   * `.json` — [{subject, level, prompt, options:[2–8 ta], correctIndex}]
   * `.csv`/`.txt` — sarlavhali: subject;level;savol;v1;v2;v3;v4;to'gri(1-4)
   * vergul yoki nuqta-vergul ajratuvchi. Qator xatolari butun importni to'xtatmaydi.
   */
  async importQuestions(filename: string, buffer: Buffer, defaults: { subject?: string; level?: number } = {}) {
    const ext = filename.split('.').pop()?.toLowerCase() ?? '';
    // PDF va Word ham qabul qilinadi: ulardan matn olinib, oddiy matn qoidasi bilan o'qiladi.
    const text = ext === 'pdf'
      ? (await readPdfPages(buffer, { maxPages: 80, noTextMessage: 'Bu PDF da öqiladigan matn topilmadi (skaner yoki rasm). Matnli PDF, Word yoki TXT yuboring.' })).join('\n')
      : ext === 'docx' ? docxToText(buffer) : buffer.toString('utf8').replace(/^\uFEFF/, '');
    if ((ext === 'pdf' || ext === 'docx') && !looksLikeQuestionText(text)) {
      throw new BadRequestException("Fayldan savol topilmadi. «Namuna PDF» dagi tartibda yozing: 1. savol, A) B) C) variantlar, töğri javob yonida *.");
    }
    const errors: string[] = [];
    let rows: CreateExamQuestionDto[];
    if (ext !== 'json' && looksLikeQuestionText(text)) {
      if (!defaults.subject) throw new BadRequestException('Matn formatida fan tanlangan bölişi kerak.');
      const parsed = parseQuestionText(text);
      errors.push(...parsed.errors);
      rows = parsed.questions.map((question) => ({
        subject: defaults.subject!,
        level: question.level ?? defaults.level ?? 1,
        prompt: question.prompt,
        options: question.options,
        correctIndex: question.correctIndex,
      }));
    } else {
      rows = ext === 'json' ? this.parseJsonImport(text) : this.parseCsvImport(text, defaults);
      rows = rows.map((row) => ({ ...row, subject: row.subject || defaults.subject || '', level: row.level || defaults.level || 0 }));
    }
    if (!rows.length && !errors.length) {
      throw new BadRequestException('Fayldan savol topilmadi. Matn (1. savol, A) B) C) D), * töğri variant), JSON yoki CSV (subject;daraja;savol;v1;v2;v3;v4;töğri) qöllab-quvvatlanadi.');
    }

    let created = 0;
    for (const row of rows) {
      try {
        await this.createQuestion(row);
        created += 1;
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : 'xato';
        errors.push(`${(row.prompt ?? '?').slice(0, 60)} — ${message}`);
      }
    }
    return { created, failed: errors.length, errors: errors.slice(0, 30) };
  }

  private parseJsonImport(text: string): CreateExamQuestionDto[] {
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      throw new BadRequestException('JSON fayl notöğri formatda.');
    }
    const list = Array.isArray(data) ? data : (data as { questions?: unknown[] })?.questions;
    if (!Array.isArray(list)) throw new BadRequestException('JSON da savollar massivi topilmadi.');
    return list as CreateExamQuestionDto[];
  }

  private parseCsvImport(text: string, defaults: { subject?: string; level?: number } = {}): CreateExamQuestionDto[] {
    const lines = text.split(/\r?\n/).filter((line) => line.trim());
    if (!lines.length) return [];

    const delimiter = lines[0].includes(';') ? ';' : ',';
    const header = this.splitCsvLine(lines[0], delimiter).map((cell) =>
      cell.trim().toLowerCase().replace(/["']/g, ''),
    );
    const col = (names: string[]) => names.map((name) => header.indexOf(name)).find((i) => i >= 0) ?? -1;

    const iSubject = col(['subject', 'fan']);
    const iLevel = col(['level', 'daraja']);
    const iPrompt = col(['prompt', 'savol', 'question']);
    const iOptions = [0, 1, 2, 3].map((n) => col([`v${n + 1}`, `option${n + 1}`, `javob${n + 1}`]));
    const iCorrect = col(['correct', 'togr', 'togri', "tögri", 'answer_index']);
    const iAnswer = col(['answer', 'javob']);

    if ((iSubject < 0 && !defaults.subject) || (iLevel < 0 && !defaults.level) || iPrompt < 0) {
      throw new BadRequestException('CSV sarlavhada savol ustuni kerak; fan va daraja ustunlari bölmasa, sahifada fan va bosqich tanlangan bölişi kerak.');
    }

    return lines.slice(1).map((line) => {
      const cells = this.splitCsvLine(line, delimiter).map((cell) => cell.trim());
      const level = iLevel >= 0 ? Number(cells[iLevel]) : (defaults.level ?? 0);
      const prompt = cells[iPrompt] ?? '';
      const hasOptions = iOptions.every((i) => i >= 0 && cells[i]);
      const dto: CreateExamQuestionDto = {
        subject: (iSubject >= 0 ? cells[iSubject] : '') || defaults.subject || '',
        level,
        prompt,
      };
      if (hasOptions) {
        dto.options = iOptions.map((i) => cells[i]);
        const correctRaw = iCorrect >= 0 ? cells[iCorrect] : '';
        const asIndex = Number(correctRaw);
        dto.correctIndex = Number.isInteger(asIndex) && asIndex >= 1 && asIndex <= 4
          ? asIndex - 1
          : iOptions.findIndex((i) => cells[i] === correctRaw || cells[i] === (iAnswer >= 0 ? cells[iAnswer] : ''));
      } else if (iAnswer >= 0) {
        dto.answer = cells[iAnswer];
      }
      return dto;
    });
  }

  /** Qo'shtirnoq ichidagi ajratuvchilarni hisobga olgan oddiy CSV qator parse. */
  private splitCsvLine(line: string, delimiter: string): string[] {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const char = line[i];
      if (inQuotes) {
        if (char === '"' && line[i + 1] === '"') { current += '"'; i += 1; }
        else if (char === '"') inQuotes = false;
        else current += char;
      } else if (char === '"') inQuotes = true;
      else if (char === delimiter) { cells.push(current); current = ''; }
      else current += char;
    }
    cells.push(current);
    return cells;
  }
}
