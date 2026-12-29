import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Support teacher KPI: har bir yakunlangan qoldirilgan dars uchun, va dars o'tgan o'quvchi mavzu testidan 90%+ olsa.
 * Summalarni Yoshulli KPI sahifasida o'zgartiradi.
 */
export class SupportLessonKpi1814700000000 implements MigrationInterface {
  name = 'SupportLessonKpi1814700000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      INSERT INTO kpi_rules (key, role, label, hint, amount, active, sort, kind, min_percent) VALUES
        ('support_lesson_done', 'support_teacher', 'Qoldirilgan dars ötildi',
         'Support qoldirilgan darsni ötib, «yakunlandi» deb belgilasa, har dars uçun.', 5000, true, 30, 'auto', 0)
      ON CONFLICT (key) DO NOTHING;
      UPDATE kpi_rules SET active = true WHERE key = 'support_student_90';
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DELETE FROM kpi_entries WHERE rule_key = 'support_lesson_done'; DELETE FROM kpi_rules WHERE key = 'support_lesson_done'; UPDATE kpi_rules SET active = false WHERE key = 'support_student_90';`);
  }
}
