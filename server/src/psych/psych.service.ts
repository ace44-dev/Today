import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { CreatePsychQuestionDto, UpdatePsychQuestionDto } from './psych.dto.js';

type Option = { text: string; flag?: boolean };
export type PsychQuestionRow = { id: number; key: string; category: string; prompt: string; options: Option[]; position: number; isActive: boolean };

const SELECT = `SELECT id, key, category, prompt, options, position, is_active AS "isActive" FROM psych_questions`;

const cleanOptions = (options: Option[]): Option[] => {
  const cleaned = options.map((option) => ({ text: option.text.trim(), ...(option.flag ? { flag: true } : {}) })).filter((option) => option.text);
  if (cleaned.length < 2) throw new BadRequestException('Kamida 2 ta variant kerak.');
  if (new Set(cleaned.map((option) => option.text.toLowerCase())).size !== cleaned.length) throw new BadRequestException('Variantlar takrorlanmasligi kerak.');
  return cleaned;
};

@Injectable()
export class PsychService {
  constructor(private readonly dataSource: DataSource) {}

  /** O'quvchi (planshet) uchun: faqat faol savollar, "e'tibor" belgilarisiz. */
  async listForStudent() {
    const rows: PsychQuestionRow[] = await this.dataSource.query(`${SELECT} WHERE is_active ORDER BY position, id`);
    return rows.map((row) => ({ id: row.key, category: row.category, prompt: row.prompt, options: row.options.map((option) => option.text) }));
  }

  /** Tahrirlash sahifasi uchun: hamma savollar, belgilar bilan. */
  listAll() {
    return this.dataSource.query(`${SELECT} ORDER BY position, id`);
  }

  async create(dto: CreatePsychQuestionDto) {
    const options = cleanOptions(dto.options);
    const [row] = await this.dataSource.query(
      `INSERT INTO psych_questions (key, category, prompt, options, position)
       VALUES ('q-' || substr(md5(random()::text || clock_timestamp()::text), 1, 10), $1, $2, $3::jsonb,
               COALESCE((SELECT MAX(position) FROM psych_questions), 0) + 10)
       RETURNING id`,
      [dto.category, dto.prompt.trim(), JSON.stringify(options)],
    );
    return this.get(row.id);
  }

  private async get(id: number): Promise<PsychQuestionRow> {
    const [row] = await this.dataSource.query(`${SELECT} WHERE id = $1`, [id]);
    if (!row) throw new NotFoundException('Savol topilmadi.');
    return row;
  }

  async update(id: number, dto: UpdatePsychQuestionDto) {
    await this.get(id);
    const sets: string[] = [];
    const params: unknown[] = [id];
    const push = (column: string, value: unknown, cast = '') => { params.push(value); sets.push(`${column} = $${params.length}${cast}`); };
    if (dto.category !== undefined) push('category', dto.category);
    if (dto.prompt !== undefined) push('prompt', dto.prompt.trim());
    if (dto.options !== undefined) push('options', JSON.stringify(cleanOptions(dto.options)), '::jsonb');
    if (dto.isActive !== undefined) push('is_active', dto.isActive);
    if (sets.length) await this.dataSource.query(`UPDATE psych_questions SET ${sets.join(', ')}, updated_at = now() WHERE id = $1`, params);
    return this.get(id);
  }

  async remove(id: number) {
    await this.get(id);
    await this.dataSource.query(`DELETE FROM psych_questions WHERE id = $1`, [id]);
    return { deleted: true };
  }

  /** Savolni ro'yxatda bir qadam yuqoriga/pastga suradi (qo'shni bilan o'rin almashadi). */
  async move(id: number, direction: 'up' | 'down') {
    await this.dataSource.transaction(async (manager) => {
      const rows: { id: number; position: number }[] = await manager.query(`SELECT id, position FROM psych_questions ORDER BY position, id FOR UPDATE`);
      const index = rows.findIndex((row) => row.id === id);
      if (index < 0) throw new NotFoundException('Savol topilmadi.');
      const target = direction === 'up' ? index - 1 : index + 1;
      if (target < 0 || target >= rows.length) return;
      const order = rows.map((row) => row.id);
      [order[index], order[target]] = [order[target], order[index]];
      for (const [i, rowId] of order.entries()) await manager.query(`UPDATE psych_questions SET position = $2 WHERE id = $1`, [rowId, (i + 1) * 10]);
    });
    return this.listAll();
  }
}
