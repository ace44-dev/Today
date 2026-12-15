import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * KPI qoidalariga: qo'lda beriladigan qoidalar (superadmin o'zi yaratadi) va natija turlari uchun daraja jadvali.
 * Daraja jadvali bo'lsa, o'qituvchi natija yuklaganda darajani tanlaydi va KPI shu daraja summasidan olinadi.
 */
export class KpiRuleLevels1802600000000 implements MigrationInterface {
  name = 'KpiRuleLevels1802600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE kpi_rules ADD COLUMN IF NOT EXISTS kind varchar(10) NOT NULL DEFAULT 'auto' CHECK (kind IN ('auto', 'manual'))`);
    await queryRunner.query(`ALTER TABLE kpi_rules ADD COLUMN IF NOT EXISTS levels jsonb NOT NULL DEFAULT '[]'::jsonb`);
    await queryRunner.query(`CREATE SEQUENCE IF NOT EXISTS kpi_seq`);
    // Boshlang'ich takliflar (superadmin o'zgartiradi): CEFR va IELTS daraja bo'yicha.
    await queryRunner.query(`
      UPDATE kpi_rules SET levels = '[{"label":"A2","amount":5000},{"label":"B1","amount":8000},{"label":"B2","amount":12000},{"label":"C1","amount":18000},{"label":"C2","amount":25000}]'::jsonb
      WHERE key = 'result_cefr' AND levels = '[]'::jsonb`);
    await queryRunner.query(`
      UPDATE kpi_rules SET levels = '[{"label":"5.5","amount":8000},{"label":"6.0","amount":10000},{"label":"6.5","amount":14000},{"label":"7.0","amount":20000},{"label":"7.5","amount":25000},{"label":"8.0","amount":30000}]'::jsonb
      WHERE key = 'result_ielts' AND levels = '[]'::jsonb`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP SEQUENCE IF EXISTS kpi_seq`);
    await queryRunner.query(`ALTER TABLE kpi_rules DROP COLUMN IF EXISTS levels`);
    await queryRunner.query(`ALTER TABLE kpi_rules DROP COLUMN IF EXISTS kind`);
  }
}
