import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Yo'riqnoma har lavozimga bitta: bo'lim nomi lavozim nomidan olinadi. Ko'proq bilishi kerak bo'lgan lavozimga
 * bo'lim yaratishda boshqa lavozimlar belgilanadi (include_position_ids): masalan menejerga Moliyachi.
 * Belgilangan lavozimning yo'riqnomasi keyin yaratilsa ham o'zi ko'rinadi.
 */
export class GuideIncludes1814000000000 implements MigrationInterface {
  name = 'GuideIncludes1814000000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE hr_guides ADD COLUMN IF NOT EXISTS include_position_ids int[] NOT NULL DEFAULT '{}'`);
    await q.query(`UPDATE hr_guides SET position_ids = position_ids[1:1] WHERE cardinality(position_ids) > 1`);
    await q.query(`UPDATE hr_guides g SET title = p.name FROM hr_positions p WHERE p.id = g.position_ids[1] AND NOT g.for_all`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE hr_guides DROP COLUMN IF EXISTS include_position_ids`);
  }
}
