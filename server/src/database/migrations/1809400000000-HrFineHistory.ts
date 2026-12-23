import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Jarimalar tarixi (kim, qaysi oy, nima uchun, qancha) va bekor qilish (nohaq jarima).
 * Ruxsatsiz kelmaslik jarimasi: ta'til so'ramagan yoki so'rovi rad etilgan ish kuni uchun.
 */
export class HrFineHistory1809400000000 implements MigrationInterface {
  name = 'HrFineHistory1809400000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE hr_pay_settings ADD COLUMN IF NOT EXISTS absent_penalty_per_day numeric(14,2)`);
    await queryRunner.query(`ALTER TABLE hr_payroll ADD COLUMN IF NOT EXISTS absent_fine numeric(14,2) NOT NULL DEFAULT 0`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS hr_fines (
        id serial PRIMARY KEY,
        employee_id int NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        month char(7) NOT NULL,
        kind text NOT NULL CHECK (kind IN ('late', 'leave', 'exam', 'absent')),
        amount numeric(14,2) NOT NULL DEFAULT 0,
        details text,
        cancelled_at timestamptz,
        cancelled_by int REFERENCES users(id) ON DELETE SET NULL,
        cancel_reason text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (employee_id, month, kind)
      )`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS hr_fines_month_idx ON hr_fines (month)`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS hr_fines`);
    await queryRunner.query(`ALTER TABLE hr_payroll DROP COLUMN IF EXISTS absent_fine`);
    await queryRunner.query(`ALTER TABLE hr_pay_settings DROP COLUMN IF EXISTS absent_penalty_per_day`);
  }
}
