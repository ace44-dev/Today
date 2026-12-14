import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Kurs rejasi: har fan uchun bitta reja, ichida tartiblangan mavzular. */
export class CoursePlans1802100000000 implements MigrationInterface {
  name = 'CoursePlans1802100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS course_plans (
        id serial PRIMARY KEY,
        subject varchar(100) NOT NULL UNIQUE,
        status varchar(10) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active')),
        source_name varchar(200) NOT NULL DEFAULT '',
        created_by integer REFERENCES users(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS course_plan_units (
        id serial PRIMARY KEY,
        plan_id integer NOT NULL REFERENCES course_plans(id) ON DELETE CASCADE,
        position integer NOT NULL CHECK (position >= 1),
        title varchar(240) NOT NULL CHECK (length(btrim(title)) > 0),
        level smallint CHECK (level IS NULL OR level BETWEEN 1 AND 4)
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_course_plan_units_plan" ON course_plan_units (plan_id, position)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS course_plan_units`);
    await queryRunner.query(`DROP TABLE IF EXISTS course_plans`);
  }
}
