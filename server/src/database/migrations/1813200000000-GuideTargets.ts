import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Yo'riqnoma bo'limi bir nechta bo'lim (department) va lavozimga ko'rinadi: masalan "Moliya" bo'limi
 * moliyachi va menejerga birdan. Ikkalasi bo'sh bo'lsa hammaga. Eski yagona department_id/position_id ko'chiriladi.
 */
export class GuideTargets1813200000000 implements MigrationInterface {
  name = 'GuideTargets1813200000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE hr_guides ADD COLUMN IF NOT EXISTS department_ids integer[] NOT NULL DEFAULT '{}'`);
    await q.query(`ALTER TABLE hr_guides ADD COLUMN IF NOT EXISTS position_ids integer[] NOT NULL DEFAULT '{}'`);
    await q.query(`UPDATE hr_guides SET position_ids = ARRAY[position_id] WHERE position_id IS NOT NULL AND cardinality(position_ids) = 0`);
    await q.query(`UPDATE hr_guides SET department_ids = ARRAY[department_id]
                    WHERE department_id IS NOT NULL AND position_id IS NULL AND cardinality(department_ids) = 0`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE hr_guides DROP COLUMN IF EXISTS position_ids`);
    await q.query(`ALTER TABLE hr_guides DROP COLUMN IF EXISTS department_ids`);
  }
}
