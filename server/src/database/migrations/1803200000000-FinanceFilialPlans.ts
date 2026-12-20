import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Moliya filiallar bo'yicha:
 * - guruh filialga bog'lanadi (to'lov guruh filiali bo'yicha hisoblanadi);
 * - moliyachi (accountant) bitta filialga biriktiriladi va faqat shu filialni ko'radi;
 * - xarajat filialga bog'lanishi mumkin;
 * - moliyachining oylik rejasi va mukofoti (mukofot KPI sifatida yoziladi).
 */
export class FinanceFilialPlans1803200000000 implements MigrationInterface {
  name = 'FinanceFilialPlans1803200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE groups ADD COLUMN IF NOT EXISTS filial_id integer REFERENCES filials(id) ON DELETE SET NULL`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_groups_filial" ON groups(filial_id)`);
    await queryRunner.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS filial_id integer REFERENCES filials(id) ON DELETE SET NULL`);
    await queryRunner.query(`ALTER TABLE expenses ADD COLUMN IF NOT EXISTS filial_id integer REFERENCES filials(id) ON DELETE SET NULL`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS finance_targets (
        user_id integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        plan numeric(14,2) NOT NULL DEFAULT 0 CHECK (plan >= 0),
        bonus numeric(14,2) NOT NULL DEFAULT 0 CHECK (bonus >= 0),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM kpi_entries WHERE rule_key = 'finance_plan'`);
    await queryRunner.query(`DROP TABLE IF EXISTS finance_targets`);
    await queryRunner.query(`ALTER TABLE expenses DROP COLUMN IF EXISTS filial_id`);
    await queryRunner.query(`ALTER TABLE users DROP COLUMN IF EXISTS filial_id`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_groups_filial"`);
    await queryRunner.query(`ALTER TABLE groups DROP COLUMN IF EXISTS filial_id`);
  }
}
