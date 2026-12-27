import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Menejer KPI'si: o'zi ro'yxatdan o'tkazgan o'quvchi 3 oy / 6 oy / 1 yil o'qisa (saqlab qolish). Summalar Yoshulli KPI sahifasida. */
export class StudentTenureKpi1812400000000 implements MigrationInterface {
  name = 'StudentTenureKpi1812400000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      INSERT INTO kpi_rules (key, role, label, hint, amount, active, sort, kind, min_percent) VALUES
        ('mgr_student_3m', 'manager', 'Öquvçi 3 oy öqidi', 'Menejer özi röyxatdan ötkazgan öquvçi 3 oy guruhda öqisa.', 10000, false, 30, 'auto', 0),
        ('mgr_student_6m', 'manager', 'Öquvçi 6 oy öqidi', 'Menejer özi röyxatdan ötkazgan öquvçi 6 oy guruhda öqisa.', 20000, false, 31, 'auto', 0),
        ('mgr_student_12m', 'manager', 'Öquvçi 1 yil öqidi', 'Menejer özi röyxatdan ötkazgan öquvçi 1 yil guruhda öqisa.', 30000, false, 32, 'auto', 0)
      ON CONFLICT (key) DO NOTHING;
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DELETE FROM kpi_entries WHERE rule_key IN ('mgr_student_3m', 'mgr_student_6m', 'mgr_student_12m')`);
    await q.query(`DELETE FROM kpi_rules WHERE key IN ('mgr_student_3m', 'mgr_student_6m', 'mgr_student_12m')`);
  }
}
