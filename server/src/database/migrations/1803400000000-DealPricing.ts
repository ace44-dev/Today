import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Suhbatda kelishilgan narx: oylik narx, chegirma (% yoki so'm), yakuniy oylik narx va birinchi oy summasi.
 * "Kelishildi" bosilganda moliyachi yozadi; menejer o'quvchini guruhga qo'yganda `group_members` ga ko'chadi.
 * `monthly_fee_override` guruh narxidan farqli (chegirmali) oylik narx, bo'sh bo'lsa guruh narxi olinadi.
 * Alohida "Birinchi oy" sahifasi olib tashlangani uchun uning KPI qoidasi ham o'chiriladi.
 */
export class DealPricing1803400000000 implements MigrationInterface {
  name = 'DealPricing1803400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE student_intakes
        ADD COLUMN IF NOT EXISTS deal_price numeric(14,0),
        ADD COLUMN IF NOT EXISTS deal_discount_type varchar(8),
        ADD COLUMN IF NOT EXISTS deal_discount_value numeric(14,2),
        ADD COLUMN IF NOT EXISTS deal_monthly numeric(14,0),
        ADD COLUMN IF NOT EXISTS deal_start_date date,
        ADD COLUMN IF NOT EXISTS deal_first_month numeric(14,0)`);
    await queryRunner.query(`ALTER TABLE student_intakes DROP CONSTRAINT IF EXISTS student_intakes_deal_discount_type_check`);
    await queryRunner.query(`ALTER TABLE student_intakes ADD CONSTRAINT student_intakes_deal_discount_type_check CHECK (deal_discount_type IS NULL OR deal_discount_type IN ('percent', 'sum'))`);
    await queryRunner.query(`ALTER TABLE group_members ADD COLUMN IF NOT EXISTS monthly_fee_override numeric(14,0)`);
    await queryRunner.query(`DELETE FROM kpi_rules WHERE key = 'first_month_set'`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE group_members DROP COLUMN IF EXISTS monthly_fee_override`);
    await queryRunner.query(`ALTER TABLE student_intakes DROP CONSTRAINT IF EXISTS student_intakes_deal_discount_type_check`);
    await queryRunner.query(`
      ALTER TABLE student_intakes
        DROP COLUMN IF EXISTS deal_price, DROP COLUMN IF EXISTS deal_discount_type, DROP COLUMN IF EXISTS deal_discount_value,
        DROP COLUMN IF EXISTS deal_monthly, DROP COLUMN IF EXISTS deal_start_date, DROP COLUMN IF EXISTS deal_first_month`);
  }
}
