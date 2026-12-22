import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Xodim imtihoniga o'zi kirishi uchun: har tayinlashga kod va parol (o'quvchi imtihonidagidek) va planshet sessiyasi. */
export class HrExamKiosk1807700000000 implements MigrationInterface {
  name = 'HrExamKiosk1807700000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE hr_exam_assignments
        ADD COLUMN IF NOT EXISTS login_code varchar(16),
        ADD COLUMN IF NOT EXISTS password_hash text,
        ADD COLUMN IF NOT EXISTS password_enc text,
        ADD COLUMN IF NOT EXISTS kiosk_token_hash text,
        ADD COLUMN IF NOT EXISTS kiosk_token_at timestamptz;
      CREATE UNIQUE INDEX IF NOT EXISTS hr_exam_assignments_login_code_uq ON hr_exam_assignments (upper(login_code)) WHERE login_code IS NOT NULL;
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`
      DROP INDEX IF EXISTS hr_exam_assignments_login_code_uq;
      ALTER TABLE hr_exam_assignments DROP COLUMN IF EXISTS kiosk_token_at, DROP COLUMN IF EXISTS kiosk_token_hash,
        DROP COLUMN IF EXISTS password_enc, DROP COLUMN IF EXISTS password_hash, DROP COLUMN IF EXISTS login_code;
    `);
  }
}
