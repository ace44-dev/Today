import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { returnedRows } from '../common/returned-rows.js';
import type { CreatePaperDto, QuestionItemDto, UpdatePaperDto } from './dto/test.dto.js';
import type { TestItem } from './hr-test-logic.js';

const PAPER_COLUMNS = `p.id, p.department_id AS "departmentId", d.name AS "departmentName", p.title, p.description, p.status,
  p.duration_min AS "durationMin", p.pass_percent AS "passPercent", p.question_count AS "questionCount", p.updated_at AS "updatedAt"`;

/** Savol to'g'riligini tekshiradi (muharrir butun ro'yxatni saqlaganda). */
export function checkQuestion(q: QuestionItemDto, index: number): string | null {
  const n = index + 1;
  if (q.correct >= q.options.length) return `${n}-savol: to‘g‘ri javob variantlar oralig‘ida bölişi kerak`;
  if (new Set(q.options.map((o) => o.toLowerCase())).size !== q.options.length) return `${n}-savol: variantlar bir-biridan farq qilişi kerak`;
  return null;
}

@Injectable()
export class HrTestPapersService {
  constructor(private readonly dataSource: DataSource) {}

  async list(filter: { departmentId?: number; status?: string }) {
    const where: string[] = []; const params: unknown[] = [];
    if (filter.departmentId) { params.push(filter.departmentId); where.push(`p.department_id = $${params.length}`); }
    if (filter.status) { params.push(filter.status); where.push(`p.status = $${params.length}`); }
    return this.dataSource.query(
      `SELECT ${PAPER_COLUMNS},
              (SELECT count(*)::int FROM hr_test_questions q WHERE q.paper_id = p.id AND q.is_active) AS "questions",
              (SELECT count(*)::int FROM hr_tests t WHERE t.paper_id = p.id AND t.status = 'done') AS "taken",
              (SELECT round(avg(t.percent))::int FROM hr_tests t WHERE t.paper_id = p.id AND t.status = 'done') AS "avgPercent"
         FROM hr_test_papers p JOIN hr_departments d ON d.id = p.department_id
        ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
        ORDER BY (p.status = 'archived'), p.updated_at DESC LIMIT 300`,
      params,
    );
  }

  /** Bölimlar va ularning nashr qilingan testlari soni (tablar uchun). */
  async departments() {
    return this.dataSource.query(
      `SELECT d.id, d.name,
              count(p.id) FILTER (WHERE p.status <> 'archived')::int AS "papers",
              count(p.id) FILTER (WHERE p.status = 'published')::int AS "published"
         FROM hr_departments d LEFT JOIN hr_test_papers p ON p.department_id = d.id GROUP BY d.id, d.name ORDER BY d.name`,
    );
  }

  private async paperRow(id: number) {
    const [row] = await this.dataSource.query(
      `SELECT ${PAPER_COLUMNS} FROM hr_test_papers p JOIN hr_departments d ON d.id = p.department_id WHERE p.id = $1`, [id]);
    if (!row) throw new NotFoundException('Test topilmadi');
    return row as { id: number; departmentId: number; status: string; title: string };
  }

  async get(id: number) {
    const paper = await this.paperRow(id);
    const questions = await this.dataSource.query(
      `SELECT id, level, text, options, correct, image_url AS "imageUrl", explanation
         FROM hr_test_questions WHERE paper_id = $1 AND is_active ORDER BY sort_order, id`, [id]);
    return { ...paper, questions };
  }

  async create(dto: CreatePaperDto, userId: number) {
    const dep = await this.dataSource.query(`SELECT 1 FROM hr_departments WHERE id = $1`, [dto.departmentId]);
    if (!dep.length) throw new NotFoundException('Bölim topilmadi');
    const [row] = await this.dataSource.query(
      `INSERT INTO hr_test_papers (department_id, title, description, duration_min, pass_percent, question_count, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [dto.departmentId, dto.title, dto.description || null, dto.durationMin ?? null, dto.passPercent ?? null, dto.questionCount ?? null, userId],
    );
    return { id: row.id as number };
  }

  async update(id: number, dto: UpdatePaperDto) {
    const paper = await this.paperRow(id);
    if (dto.status === 'published') {
      const [{ n }] = await this.dataSource.query(`SELECT count(*)::int AS n FROM hr_test_questions WHERE paper_id = $1 AND is_active`, [id]);
      if (n < 1) throw new BadRequestException('Nashr qilişdan oldin kamida bitta savol qöşing');
    }
    const sets: string[] = []; const params: unknown[] = [id];
    const add = (column: string, value: unknown) => { params.push(value); sets.push(`${column} = $${params.length}`); };
    if (dto.title !== undefined) add('title', dto.title);
    if (dto.description !== undefined) add('description', dto.description || null);
    if (dto.status !== undefined) add('status', dto.status);
    if (dto.durationMin !== undefined) add('duration_min', dto.durationMin);
    if (dto.passPercent !== undefined) add('pass_percent', dto.passPercent);
    if (dto.questionCount !== undefined) add('question_count', dto.questionCount);
    if (sets.length) await this.dataSource.query(`UPDATE hr_test_papers SET ${sets.join(', ')}, updated_at = now() WHERE id = $1`, params);
    return { id: paper.id };
  }

  /** Muharrir butun ro'yxatni saqlaydi: mavjud id lar yangilanadi, yangilari qo'shiladi, ro'yxatda yo'qlari olib tashlanadi. */
  async replaceQuestions(id: number, questions: QuestionItemDto[], userId: number) {
    const paper = await this.paperRow(id);
    for (let i = 0; i < questions.length; i += 1) {
      const error = checkQuestion(questions[i], i);
      if (error) throw new BadRequestException(error);
    }
    await this.dataSource.transaction(async (m) => {
      const existing = (await m.query(`SELECT id FROM hr_test_questions WHERE paper_id = $1`, [id])) as { id: number }[];
      const owned = new Set(existing.map((e) => e.id));
      const keep = new Set<number>();
      for (let i = 0; i < questions.length; i += 1) {
        const q = questions[i];
        const values = [q.level ?? null, q.text, JSON.stringify(q.options), q.correct, i, q.imageUrl || null, q.explanation || null];
        if (q.id && owned.has(q.id)) {
          keep.add(q.id);
          await m.query(
            `UPDATE hr_test_questions SET level = $2, text = $3, options = $4, correct = $5, sort_order = $6, image_url = $7, explanation = $8,
                    is_active = true, updated_at = now() WHERE id = $1`,
            [q.id, ...values],
          );
        } else {
          await m.query(
            `INSERT INTO hr_test_questions (paper_id, department_id, level, text, options, correct, sort_order, image_url, explanation, created_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
            [id, paper.departmentId, ...values, userId],
          );
        }
      }
      for (const e of existing) if (!keep.has(e.id)) await m.query(`DELETE FROM hr_test_questions WHERE id = $1`, [e.id]);
      await m.query(`UPDATE hr_test_papers SET updated_at = now() WHERE id = $1`, [id]);
    });
    return this.get(id);
  }

  async duplicate(id: number, userId: number) {
    const source = await this.get(id);
    const [row] = await this.dataSource.query(
      `INSERT INTO hr_test_papers (department_id, title, description, duration_min, pass_percent, question_count, created_by)
       SELECT department_id, left(title, 150) || ' (nusxa)', description, duration_min, pass_percent, question_count, $2 FROM hr_test_papers WHERE id = $1 RETURNING id`,
      [id, userId],
    );
    for (let i = 0; i < source.questions.length; i += 1) {
      const q = source.questions[i];
      await this.dataSource.query(
        `INSERT INTO hr_test_questions (paper_id, department_id, level, text, options, correct, sort_order, image_url, explanation, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [row.id, source.departmentId, q.level, q.text, JSON.stringify(q.options), q.correct, i, q.imageUrl, q.explanation, userId],
      );
    }
    return { id: row.id as number };
  }

  async remove(id: number) {
    const rows = returnedRows(await this.dataSource.query(`DELETE FROM hr_test_papers WHERE id = $1 RETURNING id`, [id]));
    if (!rows.length) throw new NotFoundException('Test topilmadi');
    return { id };
  }

  /** Test bo'yicha statistika: topshirganlar, o'rtacha foiz, o'tganlar va har savolning to'g'ri javob foizi. */
  async stats(id: number) {
    await this.paperRow(id);
    const rows = (await this.dataSource.query(
      `SELECT items, answers, percent, passed FROM hr_tests WHERE paper_id = $1 AND status = 'done'`, [id])) as
      { items: TestItem[]; answers: (number | null)[]; percent: number; passed: boolean }[];
    const per = new Map<number, { shown: number; correct: number }>();
    for (const t of rows) {
      t.items.forEach((item, i) => {
        const cur = per.get(item.qid) ?? { shown: 0, correct: 0 };
        cur.shown += 1; if (t.answers?.[i] === item.correct) cur.correct += 1;
        per.set(item.qid, cur);
      });
    }
    return {
      taken: rows.length,
      avgPercent: rows.length ? Math.round(rows.reduce((s, t) => s + t.percent, 0) / rows.length) : null,
      passRate: rows.length ? Math.round((rows.filter((t) => t.passed).length / rows.length) * 100) : null,
      questions: [...per.entries()].map(([qid, v]) => ({ qid, shown: v.shown, correctRate: Math.round((v.correct / v.shown) * 100) })),
    };
  }
}
