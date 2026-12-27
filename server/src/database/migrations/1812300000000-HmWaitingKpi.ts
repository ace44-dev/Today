import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bosh menejer KPI'si: kutilayotgan guruh ochish (kichik summa). Guruh o'quvchisiz bekor qilinsa, KPI qaytarib olinadi.
 * Faol guruhga aylantirish KPI'si uchrashuvdagi misol bo'yicha 15 000 (faqat hali tegilmagan, o'chiq bo'lsa).
 */
export class HmWaitingKpi1812300000000 implements MigrationInterface {
  name = 'HmWaitingKpi1812300000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      INSERT INTO kpi_rules (key, role, label, hint, amount, active, sort, kind, min_percent) VALUES
        ('hm_group_waiting', 'head_manager', 'Kutilayotgan guruh yaratiş',
         'Bosh menejer yangi kutilayotgan guruh yaratsa. Guruh öquvçisiz bekor qilinsa, KPI qaytarib olinadi.', 5000, false, 0, 'auto', 0)
      ON CONFLICT (key) DO NOTHING;
      UPDATE kpi_rules SET amount = 15000 WHERE key = 'hm_group_activated' AND NOT active AND amount = 50000;
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DELETE FROM kpi_entries WHERE rule_key = 'hm_group_waiting'`);
    await q.query(`DELETE FROM kpi_rules WHERE key = 'hm_group_waiting'`);
  }
}
