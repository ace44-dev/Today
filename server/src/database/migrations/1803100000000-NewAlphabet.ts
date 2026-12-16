import type { MigrationInterface, QueryRunner } from 'typeorm';
import { toNewAlphabet, toNewAlphabetDeep } from '../alphabet.js';

/**
 * Yangi alifboga o'tish (G‘→Ğ, O‘→Ö, Sh→Ş, Ch→Ç): bazadagi o'zbekcha ma'lumotnoma matnlari
 * va kod ichidagi ro'yxatlarga mos keladigan qiymatlar. Rus/turk/ingliz test savollari,
 * ismlar, e-pochta, rol va kalitlarga tegilmaydi.
 */
const NON_UZBEK_SUBJECTS = ['Ingliz tili', 'IELTS', 'Rus tili va adabiyoti', 'Turk tili'];

type TextCol = { table: string; column: string; where?: string };

const TEXT_COLUMNS: TextCol[] = [
  { table: 'courses', column: 'description' },
  { table: 'kpi_rules', column: 'label' },
  { table: 'kpi_rules', column: 'hint' },
  { table: 'shop_items', column: 'title' },
  { table: 'shop_items', column: 'description' },
  { table: 'shop_items', column: 'category' },
  { table: 'expenses', column: 'category' },
  { table: 'group_departures', column: 'reason' },
  { table: 'psych_questions', column: 'prompt' },
  { table: 'student_intakes', column: 'district' },
  { table: 'student_intakes', column: 'medium' },
  { table: 'student_intakes', column: 'goal' },
  { table: 'student_intakes', column: 'source' },
  { table: 'exam_questions', column: 'prompt', where: `subject <> ALL($1)` },
  { table: 'exam_questions', column: 'answer', where: `subject <> ALL($1)` },
  { table: 'exam_questions', column: 'topic', where: `subject <> ALL($1)` },
];

export class NewAlphabet1803100000000 implements MigrationInterface {
  name = 'NewAlphabet1803100000000';

  public async up(q: QueryRunner): Promise<void> {
    for (const { table, column, where } of TEXT_COLUMNS) {
      const rows: { id: string; v: string }[] = await q.query(
        `SELECT ctid::text AS id, "${column}" AS v FROM "${table}" WHERE "${column}" IS NOT NULL${where ? ` AND ${where}` : ''}`,
        where ? [NON_UZBEK_SUBJECTS] : [],
      );
      for (const r of rows) {
        const next = toNewAlphabet(r.v);
        if (next !== r.v) await q.query(`UPDATE "${table}" SET "${column}" = $1 WHERE ctid = $2::tid`, [next, r.id]);
      }
    }

    // jsonb: variantlar (massiv)
    const pq: { id: string; v: unknown }[] = await q.query(`SELECT ctid::text AS id, options AS v FROM psych_questions WHERE options IS NOT NULL`);
    for (const r of pq) {
      const next = toNewAlphabetDeep(r.v);
      if (JSON.stringify(next) !== JSON.stringify(r.v)) await q.query(`UPDATE psych_questions SET options = $1::jsonb WHERE ctid = $2::tid`, [JSON.stringify(next), r.id]);
    }
    const eq: { id: string; v: unknown }[] = await q.query(
      `SELECT ctid::text AS id, options AS v FROM exam_questions WHERE options IS NOT NULL AND subject <> ALL($1)`,
      [NON_UZBEK_SUBJECTS],
    );
    for (const r of eq) {
      const next = toNewAlphabetDeep(r.v);
      if (JSON.stringify(next) !== JSON.stringify(r.v)) await q.query(`UPDATE exam_questions SET options = $1::jsonb WHERE ctid = $2::tid`, [JSON.stringify(next), r.id]);
    }

    // qulay vaqtlar (text[])
    const pt: { id: string; v: string[] }[] = await q.query(`SELECT ctid::text AS id, preferred_times AS v FROM student_intakes WHERE preferred_times IS NOT NULL`);
    for (const r of pt) {
      const next = r.v.map(toNewAlphabet);
      if (next.some((x, i) => x !== r.v[i])) await q.query(`UPDATE student_intakes SET preferred_times = $1 WHERE ctid = $2::tid`, [next, r.id]);
    }
  }

  public async down(): Promise<void> {
    // Bir tomonlama o'tkazish: eski alifboga qaytarilmaydi.
  }
}
