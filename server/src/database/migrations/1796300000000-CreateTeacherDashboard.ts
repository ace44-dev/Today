import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateTeacherDashboard1796300000000 implements MigrationInterface {
  name = 'CreateTeacherDashboard1796300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "users_role_check";
      ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role"
        CHECK ("role" IN ('admin', 'student', 'teacher'));
    `);
    await queryRunner.query(`
      CREATE TABLE "school_groups" (
        "id" SERIAL PRIMARY KEY,
        "name" varchar(120) NOT NULL,
        "school_name" varchar(100) NOT NULL DEFAULT 'Roziy',
        "teacher_id" integer NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
        "schedule" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX "IDX_school_groups_teacher" ON "school_groups"("teacher_id");
    `);
    await queryRunner.query(`
      CREATE TABLE "school_students" (
        "id" SERIAL PRIMARY KEY,
        "group_id" integer NOT NULL REFERENCES "school_groups"("id") ON DELETE CASCADE,
        "full_name" varchar(180) NOT NULL,
        "grade" varchar(50) NOT NULL DEFAULT '',
        "admission_level" varchar(120) NOT NULL DEFAULT '',
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX "IDX_school_students_group" ON "school_students"("group_id", "is_active");
    `);
    await queryRunner.query(`
      CREATE TABLE "lesson_plans" (
        "id" SERIAL PRIMARY KEY,
        "group_id" integer NOT NULL REFERENCES "school_groups"("id") ON DELETE CASCADE,
        "lesson_date" date NOT NULL,
        "topic" varchar(240) NOT NULL,
        "homework" text NOT NULL DEFAULT '',
        "created_by" integer NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_lesson_plans_group_date" UNIQUE ("group_id", "lesson_date")
      );
      CREATE INDEX "IDX_lesson_plans_date" ON "lesson_plans"("lesson_date");
    `);
    await queryRunner.query(`
      CREATE TABLE "lesson_journal_entries" (
        "id" SERIAL PRIMARY KEY,
        "lesson_id" integer NOT NULL REFERENCES "lesson_plans"("id") ON DELETE CASCADE,
        "student_id" integer NOT NULL REFERENCES "school_students"("id") ON DELETE CASCADE,
        "grade" smallint CHECK ("grade" IS NULL OR "grade" BETWEEN 1 AND 5),
        "attendance" varchar(12) NOT NULL DEFAULT 'present'
          CHECK ("attendance" IN ('present', 'absent', 'late')),
        "discipline" varchar(16) NOT NULL DEFAULT 'good'
          CHECK ("discipline" IN ('good', 'warning', 'issue')),
        "note" varchar(500) NOT NULL DEFAULT '',
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_journal_lesson_student" UNIQUE ("lesson_id", "student_id")
      );
      CREATE INDEX "IDX_journal_student" ON "lesson_journal_entries"("student_id", "updated_at");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "lesson_journal_entries"');
    await queryRunner.query('DROP TABLE "lesson_plans"');
    await queryRunner.query('DROP TABLE "school_students"');
    await queryRunner.query('DROP TABLE "school_groups"');
    await queryRunner.query('ALTER TABLE "users" DROP CONSTRAINT "CHK_users_role"');
    await queryRunner.query(`ALTER TABLE "users" ADD CONSTRAINT "users_role_check" CHECK ("role" IN ('admin', 'student'))`);
  }
}
