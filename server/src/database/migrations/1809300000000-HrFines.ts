import { MigrationInterface, QueryRunner } from 'typeorm';

/** Jarimalar: ortiqcha ta'til kunlari, past imtihon natijasi va har kechikish uchun summa (superadmin belgilaydi). */
export class HrFines1809300000000 implements MigrationInterface {
  name = 'HrFines1809300000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE hr_pay_settings
      ADD COLUMN IF NOT EXISTS late_penalty_per_time numeric(14,2),
      ADD COLUMN IF NOT EXISTS leave_free_days_month int,
      ADD COLUMN IF NOT EXISTS leave_penalty_per_day numeric(14,2),
      ADD COLUMN IF NOT EXISTS exam_min_percent int,
      ADD COLUMN IF NOT EXISTS exam_penalty numeric(14,2)`);
    await queryRunner.query(`ALTER TABLE hr_payroll
      ADD COLUMN IF NOT EXISTS late_times int NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS leave_extra_days int NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS leave_fine numeric(14,2) NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS exam_fails int NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS exam_fine numeric(14,2) NOT NULL DEFAULT 0`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE hr_payroll DROP COLUMN IF EXISTS late_times, DROP COLUMN IF EXISTS leave_extra_days,
      DROP COLUMN IF EXISTS leave_fine, DROP COLUMN IF EXISTS exam_fails, DROP COLUMN IF EXISTS exam_fine`);
    await queryRunner.query(`ALTER TABLE hr_pay_settings DROP COLUMN IF EXISTS late_penalty_per_time, DROP COLUMN IF EXISTS leave_free_days_month,
      DROP COLUMN IF EXISTS leave_penalty_per_day, DROP COLUMN IF EXISTS exam_min_percent, DROP COLUMN IF EXISTS exam_penalty`);
  }
}
