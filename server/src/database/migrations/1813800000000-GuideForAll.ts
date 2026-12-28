import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Yo'riqnoma bo'limlari lavozimdan belgilanadi: lavozim o'zi bilishi kerak bo'lgan bo'limlarni tanlaydi.
 * Bo'limda faqat "hamma xodim uchun" belgisi qoladi. Eski "hech kim tanlanmagan = hammaga" shu belgiga o'tadi,
 * butun HR bo'limiga berilganlar esa o'sha bo'limdagi lavozimlarga yoyiladi.
 */
export class GuideForAll1813800000000 implements MigrationInterface {
  name = 'GuideForAll1813800000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE hr_guides ADD COLUMN IF NOT EXISTS for_all boolean NOT NULL DEFAULT false`);
    await q.query(`UPDATE hr_guides SET for_all = true WHERE cardinality(department_ids) = 0 AND cardinality(position_ids) = 0`);
    await q.query(`
      UPDATE hr_guides g SET
        position_ids = ARRAY(SELECT DISTINCT x FROM unnest(g.position_ids || coalesce((SELECT array_agg(p.id) FROM hr_positions p WHERE p.department_id = ANY(g.department_ids)), '{}')) AS x ORDER BY x),
        department_ids = '{}'
      WHERE cardinality(g.department_ids) > 0`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE hr_guides DROP COLUMN IF EXISTS for_all`);
  }
}
