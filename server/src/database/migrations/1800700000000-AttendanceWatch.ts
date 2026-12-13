import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Davomatni kim va qachon olgani darsga yoziladi (KPI shunga qarab: o'qituvchi olsa — o'qituvchiga,
 * kechiksa menejer olib chiqadi — menejerga). Dars boshlanib, belgilangan daqiqada davomat olinmasa menejerga xabar ketadi.
 */
export class AttendanceWatch1800700000000 implements MigrationInterface {
  name = 'AttendanceWatch1800700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "lesson_plans"
        ADD COLUMN IF NOT EXISTS "attendance_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS "attendance_role" varchar(12),
        ADD COLUMN IF NOT EXISTS "attendance_at" timestamptz,
        ADD COLUMN IF NOT EXISTS "attendance_kpi" integer NOT NULL DEFAULT 0 CHECK ("attendance_kpi" >= 0);
      CREATE INDEX IF NOT EXISTS "idx_lesson_plans_attendance_by" ON "lesson_plans" ("attendance_by", "attendance_at");

      -- Eski darslar: jurnal yozuvi bor bo'lsa, davomat olingan deb hisoblanadi (KPI berilmaydi, ogohlantirish chiqmaydi).
      UPDATE "lesson_plans" l SET "attendance_at" = l."updated_at"
        WHERE l."attendance_at" IS NULL AND EXISTS (SELECT 1 FROM "lesson_journal_entries" e WHERE e."lesson_id" = l."id");

      CREATE TABLE IF NOT EXISTS "attendance_settings" (
        "id" smallint PRIMARY KEY DEFAULT 1 CHECK ("id" = 1),
        "grace_minutes" integer NOT NULL DEFAULT 15 CHECK ("grace_minutes" BETWEEN 1 AND 180),
        "teacher_kpi" integer NOT NULL DEFAULT 0 CHECK ("teacher_kpi" >= 0),
        "manager_kpi" integer NOT NULL DEFAULT 0 CHECK ("manager_kpi" >= 0),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );
      INSERT INTO "attendance_settings" ("id") VALUES (1) ON CONFLICT DO NOTHING;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS "attendance_settings";
      DROP INDEX IF EXISTS "idx_lesson_plans_attendance_by";
      ALTER TABLE "lesson_plans" DROP COLUMN IF EXISTS "attendance_kpi", DROP COLUMN IF EXISTS "attendance_at",
        DROP COLUMN IF EXISTS "attendance_role", DROP COLUMN IF EXISTS "attendance_by";
    `);
  }
}
