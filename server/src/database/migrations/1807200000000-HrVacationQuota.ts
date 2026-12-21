import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Yillik ta'til kunlari: maosh sozlamalari bilan bir xil 3 qatlamli (xodim → lavozim → umumiy). Bo'sh bo'lsa cheklov yo'q. */
export class HrVacationQuota1807200000000 implements MigrationInterface {
  name = 'HrVacationQuota1807200000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE hr_pay_settings ADD COLUMN IF NOT EXISTS vacation_days_per_year int;
      ALTER TABLE hr_pay_settings DROP CONSTRAINT IF EXISTS hr_pay_settings_vacation_check;
      ALTER TABLE hr_pay_settings ADD CONSTRAINT hr_pay_settings_vacation_check CHECK (vacation_days_per_year IS NULL OR vacation_days_per_year BETWEEN 0 AND 120);
    `);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE hr_pay_settings DROP COLUMN IF EXISTS vacation_days_per_year`);
  }
}
