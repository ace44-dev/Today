import { MigrationInterface, QueryRunner } from 'typeorm';

/** Har mavzu uchun examiner yozadi: qanday o'tiladi va dars qachon o'tilgan hisoblanadi. */
export class CoursePlanUnitGuide1809700000000 implements MigrationInterface {
  name = 'CoursePlanUnitGuide1809700000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE course_plan_units ADD COLUMN IF NOT EXISTS how_to_teach text NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS done_criteria text NOT NULL DEFAULT ''`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE course_plan_units DROP COLUMN IF EXISTS how_to_teach, DROP COLUMN IF EXISTS done_criteria`);
  }
}
