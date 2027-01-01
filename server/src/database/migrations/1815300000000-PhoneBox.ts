import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Telefon qutisi: qabulda "telefoni bormi / olib keladimi" javobi va har kungi topshirish (QR) yoki o'qituvchi yozgan sabab. */
export class PhoneBox1815300000000 implements MigrationInterface {
  name = 'PhoneBox1815300000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE student_intakes ADD COLUMN IF NOT EXISTS has_phone boolean`);
    await q.query(`ALTER TABLE student_intakes ADD COLUMN IF NOT EXISTS brings_phone boolean`);
    await q.query(`
      CREATE TABLE IF NOT EXISTS phone_handins (
        id serial PRIMARY KEY,
        student_id int NOT NULL REFERENCES school_students(id) ON DELETE CASCADE,
        day date NOT NULL,
        handed_at timestamptz,
        reason varchar(20) CHECK (reason IN ('no_phone', 'not_brought', 'sent')),
        reason_by int REFERENCES users(id) ON DELETE SET NULL,
        reason_at timestamptz,
        UNIQUE (student_id, day)
      )`);
    await q.query(`CREATE INDEX IF NOT EXISTS phone_handins_day_idx ON phone_handins (day)`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS phone_handins`);
    await q.query(`ALTER TABLE student_intakes DROP COLUMN IF EXISTS brings_phone`);
    await q.query(`ALTER TABLE student_intakes DROP COLUMN IF EXISTS has_phone`);
  }
}
