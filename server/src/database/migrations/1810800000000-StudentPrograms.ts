import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * O'quvchi dasturlari va belgilari: guruh a'zoligida dastur ("2+6" — davlat subsidiyasi: 2 oy o'quvchi, 6 oygacha Yoshlar ishlari agentligi),
 * o'quvchida erkin belgilar (masalan "QBK") va eski hisobotdan ko'chirilgan izoh.
 */
export class StudentPrograms1810800000000 implements MigrationInterface {
  name = 'StudentPrograms1810800000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE group_members ADD COLUMN IF NOT EXISTS program varchar(30)`);
    await q.query(`ALTER TABLE student_intakes ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}'`);
    await q.query(`ALTER TABLE student_intakes ADD COLUMN IF NOT EXISTS import_note text`);
    await q.query(`
      INSERT INTO payment_methods (key, label, active, sort)
      SELECT 'program26', '2+6 platforma (davlat)', true, coalesce((SELECT max(sort) FROM payment_methods), 0) + 1
      WHERE NOT EXISTS (SELECT 1 FROM payment_methods WHERE key = 'program26')
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE student_intakes DROP COLUMN IF EXISTS import_note`);
    await q.query(`ALTER TABLE student_intakes DROP COLUMN IF EXISTS tags`);
    await q.query(`ALTER TABLE group_members DROP COLUMN IF EXISTS program`);
  }
}
