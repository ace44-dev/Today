import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Jurnal darsi kurs rejasidagi mavzuga ulanadi (ixtiyoriy). Mavzu o'chirilsa, dars mavzu matni bilan qoladi. */
export class LessonPlanUnit1802200000000 implements MigrationInterface {
  name = 'LessonPlanUnit1802200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE lesson_plans ADD COLUMN IF NOT EXISTS unit_id integer REFERENCES course_plan_units(id) ON DELETE SET NULL`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_lesson_plans_unit" ON lesson_plans(unit_id) WHERE unit_id IS NOT NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_lesson_plans_unit"`);
    await queryRunner.query(`ALTER TABLE lesson_plans DROP COLUMN IF EXISTS unit_id`);
  }
}
