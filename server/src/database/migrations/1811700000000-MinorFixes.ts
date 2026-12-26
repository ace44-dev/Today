import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Mayda tuzatishlar: bir o'quvchi faqat bitta lidga bog'lanadi; bitta telefon raqamidan faqat bitta tashqi hamkor;
 * oylik varaqasida to'liq oylik ham saqlanadi (oy o'rtasida kelganda izoh uchun).
 */
export class MinorFixes1811700000000 implements MigrationInterface {
  name = 'MinorFixes1811700000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS sales_leads_student_uq ON sales_leads (student_id) WHERE student_id IS NOT NULL`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS sales_partners_outside_phone_uq ON sales_partners (phone_digits) WHERE kind = 'outside' AND phone_digits IS NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE hr_payroll ADD COLUMN IF NOT EXISTS base_full numeric(14,2)`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE hr_payroll DROP COLUMN IF EXISTS base_full`);
    await queryRunner.query(`DROP INDEX IF EXISTS sales_partners_outside_phone_uq`);
    await queryRunner.query(`DROP INDEX IF EXISTS sales_leads_student_uq`);
  }
}
