import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Moliyachi uchun oylik plan KPI qoidasi: belgilangan summa (so'm yoki dollar) plan foiziga qarab beriladi, oydan keyin `grace_days` kun ichida qolganini ham olish mumkin. */
export class KpiPlanRule1808000000000 implements MigrationInterface {
  name = 'KpiPlanRule1808000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE kpi_rules DROP CONSTRAINT IF EXISTS kpi_rules_kind_check;
      ALTER TABLE kpi_rules ADD CONSTRAINT kpi_rules_kind_check CHECK (kind IN ('auto', 'manual', 'plan'));
      ALTER TABLE kpi_rules
        ADD COLUMN IF NOT EXISTS currency varchar(3) NOT NULL DEFAULT 'UZS',
        ADD COLUMN IF NOT EXISTS usd_rate integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS grace_days integer NOT NULL DEFAULT 0;
      INSERT INTO kpi_rules (key, role, label, hint, amount, active, sort, kind, grace_days)
      VALUES ('accountant_plan', 'accountant', 'Oylik plan bajarilishi',
              'Moliyachining guruhlaridagi oylik reja qancha foiz yig‘ilsa, belgilangan summaning shuncha foizi beriladi. Oy tugagach belgilangan kun ichida yig‘ilgan to‘lov ham hisoblanadi.',
              0, true, (SELECT COALESCE(MAX(sort), 0) + 1 FROM kpi_rules), 'plan', 15)
      ON CONFLICT (key) DO NOTHING;
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM kpi_entries WHERE rule_key = 'accountant_plan';
      DELETE FROM kpi_rules WHERE key = 'accountant_plan';
      ALTER TABLE kpi_rules DROP CONSTRAINT IF EXISTS kpi_rules_kind_check;
      ALTER TABLE kpi_rules ADD CONSTRAINT kpi_rules_kind_check CHECK (kind IN ('auto', 'manual'));
      ALTER TABLE kpi_rules DROP COLUMN IF EXISTS currency, DROP COLUMN IF EXISTS usd_rate, DROP COLUMN IF EXISTS grace_days;
    `);
  }
}
