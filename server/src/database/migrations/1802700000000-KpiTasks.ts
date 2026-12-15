import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * KPI qayta qurildi: baho tizimi (yaxshi/o'rtacha/yomon) va qo'lda berish olib tashlandi.
 * KPI faqat ish 100% bajarilganda beriladi: tayyor ishlar avtomatik, boshqa ishlar vazifa (tasks) orqali.
 * Vazifaga KPI summasi qo'yiladi; oxirgi bosqich bajarilganda summa xodimga yoziladi.
 * KPI olib qo'yish (jarima): kpi_entries'da manfiy summa.
 */
export class KpiTasks1802700000000 implements MigrationInterface {
  name = 'KpiTasks1802700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS kpi_amount integer NOT NULL DEFAULT 0 CHECK (kpi_amount >= 0)`);
    await queryRunner.query(`ALTER TABLE kpi_entries DROP CONSTRAINT IF EXISTS kpi_entries_amount_check`);
    await queryRunner.query(`ALTER TABLE kpi_entries ADD CONSTRAINT kpi_entries_amount_check CHECK (amount <> 0)`);
    await queryRunner.query(`DELETE FROM kpi_entries WHERE ref_type = 'manual'`);
    await queryRunner.query(`DELETE FROM kpi_rules WHERE kind = 'manual'`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM kpi_entries WHERE amount < 0`);
    await queryRunner.query(`ALTER TABLE kpi_entries DROP CONSTRAINT IF EXISTS kpi_entries_amount_check`);
    await queryRunner.query(`ALTER TABLE kpi_entries ADD CONSTRAINT kpi_entries_amount_check CHECK (amount > 0)`);
    await queryRunner.query(`ALTER TABLE tasks DROP COLUMN IF EXISTS kpi_amount`);
  }
}
