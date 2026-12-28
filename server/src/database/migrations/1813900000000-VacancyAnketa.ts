import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Vakansiya anketalari (Ustoz / Menejer) va hamkor anketasi. */
export class VacancyAnketa1813900000000 implements MigrationInterface {
  name = 'VacancyAnketa1813900000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE hr_applications
      ADD COLUMN IF NOT EXISTS position varchar(60),
      ADD COLUMN IF NOT EXISTS form_kind varchar(20) CHECK (form_kind IS NULL OR form_kind IN ('teacher', 'manager')),
      ADD COLUMN IF NOT EXISTS answers jsonb`);
    await q.query(`ALTER TABLE sales_partners
      ADD COLUMN IF NOT EXISTS birth_year smallint CHECK (birth_year IS NULL OR birth_year BETWEEN 1920 AND 2030),
      ADD COLUMN IF NOT EXISTS address varchar(200),
      ADD COLUMN IF NOT EXISTS profession varchar(120),
      ADD COLUMN IF NOT EXISTS workplace varchar(160)`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE sales_partners DROP COLUMN IF EXISTS workplace, DROP COLUMN IF EXISTS profession, DROP COLUMN IF EXISTS address, DROP COLUMN IF EXISTS birth_year`);
    await q.query(`ALTER TABLE hr_applications DROP COLUMN IF EXISTS answers, DROP COLUMN IF EXISTS form_kind, DROP COLUMN IF EXISTS position`);
  }
}
