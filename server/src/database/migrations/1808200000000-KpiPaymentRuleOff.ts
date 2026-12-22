import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Moliyachi KPI'si endi har to'lov uchun emas, oylik plan foizi (yig'ilgan pul) bo'yicha beriladi.
 * Eski "To'lov qayd etildi" qoidasi o'chiriladi (yozuvlar tarixi saqlanadi).
 */
export class KpiPaymentRuleOff1808200000000 implements MigrationInterface {
  name = 'KpiPaymentRuleOff1808200000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`UPDATE kpi_rules SET active = false, updated_at = now() WHERE key = 'payment_recorded'`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`UPDATE kpi_rules SET active = true, updated_at = now() WHERE key = 'payment_recorded'`);
  }
}
