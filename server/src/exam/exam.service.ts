import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { likeTerm, queryPaged, WhereBuilder, type PageParams } from '../common/pagination.js';
import { returnedRows } from '../common/returned-rows.js';
import type { ExamQuestion } from './exam-scoring.js';
import type {
  CreateExamQuestionDto,
  UpdateExamQuestionDto,
} from './dto/exam.dto.js';

/** Test har darajada aynan shuncha savoldan iborat (frontend ham shunga tayanadi). */
export const QUESTIONS_PER_LEVEL = 10;

const QUESTION_SELECT = `
  SELECT id, subject, level, prompt, answer, is_active AS "isActive",
         created_at AS "createdAt"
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
  constructor(private readonly dataSource: DataSource) {}

  /** Fanlar va har bir daraja bo'yicha faol savollar soni. */
  async subjects() {
    const rows: { subject: string; level: number; count: number }[] =
      await this.dataSource.query(
        `SELECT subject, level,
                COUNT(*) FILTER (WHERE is_active)::int AS count
         FROM exam_questions
         GROUP BY subject, level`,
      );

    const bySubject = new Map<string, number[]>();
    for (const row of rows) {
      const counts = bySubject.get(row.subject) ?? [0, 0, 0];
      counts[row.level - 1] = row.count;
      bySubject.set(row.subject, counts);
    }

    return [...bySubject.entries()]
      .map(([subject, levels]) => ({
        subject,
        levels,
        ready: levels.every((count) => count >= QUESTIONS_PER_LEVEL),
      }))
      .sort((a, b) => a.subject.localeCompare(b.subject, 'uz'));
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
      .add((p) => `(lower(prompt) LIKE ${p} OR lower(answer) LIKE ${p})`, likeTerm(filters.q));
    return queryPaged(this.dataSource, {
      select: QUESTION_SELECT,
      countFrom: 'SELECT COUNT(*)::int AS n FROM exam_questions',
      where,
      orderBy: 'subject, level, is_active DESC, position, id',
      paging: filters.paging ?? null,
    });
  }

  async createQuestion(dto: CreateExamQuestionDto) {
    const [{ position }] = await this.dataSource.query(
      `SELECT COALESCE(MAX(position), -1) + 1 AS position
       FROM exam_questions WHERE subject = $1 AND level = $2`,
      [dto.subject.trim(), dto.level],
    );
    const rows = await this.dataSource.query(
      `INSERT INTO exam_questions (subject, level, position, prompt, answer)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [dto.subject.trim(), dto.level, position, dto.prompt.trim(), dto.answer.trim()],
    );
    return this.findQuestion(rows[0].id);
  }

  async updateQuestion(id: number, dto: UpdateExamQuestionDto) {
    const current = await this.findQuestion(id);
    const updated = returnedRows(
      await this.dataSource.query(
        `UPDATE exam_questions
         SET subject = $2, level = $3, prompt = $4, answer = $5, is_active = $6
         WHERE id = $1 RETURNING id`,
        [
          id,
          dto.subject?.trim() ?? current.subject,
          dto.level ?? current.level,
          dto.prompt?.trim() ?? current.prompt,
          dto.answer?.trim() ?? current.answer,
          dto.isActive ?? current.isActive,
        ],
      ),
    );
    if (!updated[0]) throw new NotFoundException('Savol topilmadi.');
    return this.findQuestion(id);
  }

  private async findQuestion(id: number) {
    const rows = await this.dataSource.query(`${QUESTION_SELECT} WHERE id = $1`, [id]);
    if (!rows[0]) throw new NotFoundException('Savol topilmadi.');
    return rows[0];
  }

  /**
   * Fan bo'yicha 30 savollik test tuzadi: har darajadan 10 tadan tasodifiy
   * faol savol, variantlar shu fandagi boshqa javoblardan olinadi.
   */
  async buildTest(subject: string) {
    const rows: { level: number; prompt: string; answer: string }[] =
      await this.dataSource.query(
        `SELECT level, prompt, answer FROM exam_questions
         WHERE subject = $1 AND is_active = true`,
        [subject],
      );
    if (rows.length === 0) {
      throw new NotFoundException('Bu fan bo‘yicha savollar topilmadi.');
    }

    const answerPool = [...new Set(rows.map((row) => row.answer))];
    const questions = [];

    for (const level of [1, 2, 3]) {
      const atLevel = rows.filter((row) => row.level === level);
      if (atLevel.length < QUESTIONS_PER_LEVEL) {
        throw new BadRequestException(
          `${subject}: ${level}-darajada kamida ${QUESTIONS_PER_LEVEL} ta faol savol kerak (hozir ${atLevel.length} ta).`,
        );
      }
      for (const row of shuffle(atLevel).slice(0, QUESTIONS_PER_LEVEL)) {
        const distractors = shuffle(answerPool.filter((a) => a !== row.answer)).slice(0, 3);
        const choices = shuffle([row.answer, ...distractors]);
        questions.push({
          level,
          prompt: row.prompt,
          choices,
          answerIndex: choices.indexOf(row.answer),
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
    return questions.map(({ prompt, choices, answerIndex }, id) => ({
      id,
      prompt,
      choices,
      answerIndex,
    }));
  }

  /** Fanda har uch darajada yetarli faol savol bormi? */
  async isSubjectReady(subject: string): Promise<boolean> {
    const found = (await this.subjects()).find((item) => item.subject === subject);
    return Boolean(found?.ready);
  }
}
