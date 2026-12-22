import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Xodimning doimiy imtihon kirish kodi va paroli (o'quvchi kabineti kabi): har imtihonga alohida kod kerak emas.
 * Oldingi (tayinlashga alohida kod) ustunlari olib tashlanadi.
 */
export class HrEmployeeExamLogin1807800000000 implements MigrationInterface {
  name = 'HrEmployeeExamLogin1807800000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE employees
        ADD COLUMN IF NOT EXISTS exam_code varchar(16),
        ADD COLUMN IF NOT EXISTS exam_password_hash text,
        ADD COLUMN IF NOT EXISTS exam_password_enc text,
        ADD COLUMN IF NOT EXISTS kiosk_token_hash text,
        ADD COLUMN IF NOT EXISTS kiosk_token_at timestamptz;
      CREATE UNIQUE INDEX IF NOT EXISTS employees_exam_code_uq ON employees (upper(exam_code)) WHERE exam_code IS NOT NULL;
      DROP INDEX IF EXISTS hr_exam_assignments_login_code_uq;
      ALTER TABLE hr_exam_assignments
        DROP COLUMN IF EXISTS login_code, DROP COLUMN IF EXISTS password_hash, DROP COLUMN IF EXISTS password_enc,
        DROP COLUMN IF EXISTS kiosk_token_hash, DROP COLUMN IF EXISTS kiosk_token_at;
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`
      DROP INDEX IF EXISTS employees_exam_code_uq;
      ALTER TABLE employees DROP COLUMN IF EXISTS kiosk_token_at, DROP COLUMN IF EXISTS kiosk_token_hash,
        DROP COLUMN IF EXISTS exam_password_enc, DROP COLUMN IF EXISTS exam_password_hash, DROP COLUMN IF EXISTS exam_code;
    `);
  }
}
