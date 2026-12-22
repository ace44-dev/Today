import { MigrationInterface, QueryRunner } from 'typeorm';

/** Moliyachi "kelishildi" KPI'si uchun ixtiyoriy: chegirma foizi qadar kamaytirish (sukut bo'yicha yoqiq). */
export class KpiDiscountScaled1808100000000 implements MigrationInterface {
  name = 'KpiDiscountScaled1808100000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE kpi_rules ADD COLUMN IF NOT EXISTS discount_scaled boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`UPDATE kpi_rules SET discount_scaled = true WHERE key = 'deal_agreed'`);
    await queryRunner.query(
      `UPDATE kpi_rules SET hint = 'Narx kelishilganda. Chegirma qancha katta bo''lsa, KPI shuncha kam beriladi.' WHERE key = 'deal_agreed'`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE kpi_rules DROP COLUMN IF EXISTS discount_scaled`);
  }
}
