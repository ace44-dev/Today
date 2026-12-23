import { MigrationInterface, QueryRunner } from 'typeorm';

/** Moliyachi plan KPI'si: reja kamida shu foiz yig'ilganda KPI beriladi (0 = chegara yo'q). */
export class KpiPlanMinPercent1808900000000 implements MigrationInterface {
  name = 'KpiPlanMinPercent1808900000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE kpi_rules ADD COLUMN IF NOT EXISTS min_percent integer NOT NULL DEFAULT 0`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE kpi_rules DROP COLUMN IF EXISTS min_percent`);
  }
}
