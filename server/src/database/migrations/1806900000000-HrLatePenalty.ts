import type { MigrationInterface, QueryRunner } from 'typeorm';

/** HR: kech qolish jarimasi (3 qatlamli sozlama) va oylikda alohida ushlanma. */
export class HrLatePenalty1806900000000 implements MigrationInterface {
  name = 'HrLatePenalty1806900000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE hr_pay_settings ADD COLUMN IF NOT EXISTS late_penalty_per_min numeric(12,0);
      ALTER TABLE hr_pay_settings ADD COLUMN IF NOT EXISTS late_free_min int;
      UPDATE hr_pay_settings SET late_penalty_per_min = COALESCE(late_penalty_per_min, 0), late_free_min = COALESCE(late_free_min, 0) WHERE scope = 'global';
      ALTER TABLE hr_payroll ADD COLUMN IF NOT EXISTS late_deduction numeric(14,0) NOT NULL DEFAULT 0;
    `);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE hr_payroll DROP COLUMN IF EXISTS late_deduction;
      ALTER TABLE hr_pay_settings DROP COLUMN IF EXISTS late_free_min;
      ALTER TABLE hr_pay_settings DROP COLUMN IF EXISTS late_penalty_per_min;
    `);
  }
}
