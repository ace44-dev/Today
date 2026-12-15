import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Moliyachi (buxgalter) ishlari uchun KPI qoidalari: o'quvchi bilan kelishuv, birinchi oy summasi, to'lovni qayd etish.
 * kpi_entries.ref_id matnga o'tkazildi: o'quvchi anketasining raqami uuid, son emas (oldin anketa KPI'si yozilmay xato berardi).
 */
export class KpiFinance1802800000000 implements MigrationInterface {
  name = 'KpiFinance1802800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE kpi_entries ALTER COLUMN ref_id TYPE varchar(64) USING ref_id::text`);
    await queryRunner.query(`
      INSERT INTO kpi_rules (key, role, label, hint, amount, sort) VALUES
        ('deal_agreed',     'accountant', 'O‘quvchi bilan kelishildi', 'Imtihondan keyingi suhbatda o‘quvchi kurs narxiga rozi bo‘lsa (“Kelishildi”), qarorni qayd etgan moliyachiga.', 0, 50),
        ('first_month_set', 'accountant', 'Birinchi oy summasi kiritildi', 'Yangi o‘quvchining birinchi oy summasini kiritgan moliyachiga.', 0, 51),
        ('payment_recorded','accountant', 'To‘lov qayd etildi', 'O‘quvchidan olingan to‘lovni tizimga yozganda, har bir to‘lov uchun. To‘lov o‘chirilsa, KPI ham olib tashlanadi.', 0, 52)
      ON CONFLICT (key) DO NOTHING`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM kpi_entries WHERE rule_key IN ('deal_agreed', 'first_month_set', 'payment_recorded')`);
    await queryRunner.query(`DELETE FROM kpi_rules WHERE key IN ('deal_agreed', 'first_month_set', 'payment_recorded')`);
    await queryRunner.query(`DELETE FROM kpi_entries WHERE ref_id !~ '^[0-9]+$'`);
    await queryRunner.query(`ALTER TABLE kpi_entries ALTER COLUMN ref_id TYPE integer USING ref_id::integer`);
  }
}
