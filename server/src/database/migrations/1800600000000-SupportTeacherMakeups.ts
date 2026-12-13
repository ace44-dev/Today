import type { MigrationInterface, QueryRunner } from 'typeorm';

const ROLES = ['superadmin', 'manager', 'examiner', 'teacher', 'publisher', 'student', 'author', 'warehouse', 'branch', 'tablet', 'yurist', 'accountant'];
const list = (roles: string[]) => roles.map((role) => `'${role}'`).join(', ');

/**
 * `support_teacher` — yordamchi o'qituvchi: o'quvchi kelmagan darslarni keyinroq o'tib beradi.
 * Qoldirilgan dars uchun pul asosiy o'qituvchiga emas, shu darsni o'tgan support teacherga hisoblanadi.
 */
export class SupportTeacherMakeups1800600000000 implements MigrationInterface {
  name = 'SupportTeacherMakeups1800600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role"`);
    await queryRunner.query(`ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role" CHECK ("role" IN (${list([...ROLES, 'support_teacher'])}))`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "makeup_settings" (
        "id" smallint PRIMARY KEY DEFAULT 1 CHECK ("id" = 1),
        "teacher_rate" integer NOT NULL DEFAULT 0 CHECK ("teacher_rate" >= 0),
        "support_rate" integer NOT NULL DEFAULT 0 CHECK ("support_rate" >= 0),
        "makeup_from" date NOT NULL DEFAULT CURRENT_DATE,
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );
      INSERT INTO "makeup_settings" ("id") VALUES (1) ON CONFLICT DO NOTHING;

      CREATE TABLE IF NOT EXISTS "makeup_lessons" (
        "id" serial PRIMARY KEY,
        "lesson_id" integer NOT NULL REFERENCES "lesson_plans"("id") ON DELETE CASCADE,
        "student_id" integer NOT NULL REFERENCES "school_students"("id") ON DELETE CASCADE,
        "status" varchar(10) NOT NULL DEFAULT 'open' CHECK ("status" IN ('open', 'assigned', 'done', 'cancelled')),
        "support_teacher_id" integer REFERENCES "users"("id") ON DELETE RESTRICT,
        "scheduled_date" date,
        "topic" varchar(240) NOT NULL DEFAULT '',
        "note" varchar(1000) NOT NULL DEFAULT '',
        "completed_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        UNIQUE ("lesson_id", "student_id"),
        CHECK (("status" IN ('assigned', 'done')) = ("support_teacher_id" IS NOT NULL) OR "status" = 'cancelled')
      );
      CREATE INDEX IF NOT EXISTS "idx_makeup_status" ON "makeup_lessons" ("status");
      CREATE INDEX IF NOT EXISTS "idx_makeup_support" ON "makeup_lessons" ("support_teacher_id", "completed_at");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "makeup_lessons"; DROP TABLE IF EXISTS "makeup_settings";`);
    await queryRunner.query(`DELETE FROM "users" WHERE "role" = 'support_teacher'`);
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role"`);
    await queryRunner.query(`ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role" CHECK ("role" IN (${list(ROLES)}))`);
  }
}
