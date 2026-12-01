import type { MigrationInterface, QueryRunner } from 'typeorm';

export class NormalizeTeacherSchoolModel1796400000000 implements MigrationInterface {
  name = 'NormalizeTeacherSchoolModel1796400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "schools" (
        "id" SERIAL PRIMARY KEY,
        "name" varchar(120) NOT NULL UNIQUE,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
      INSERT INTO "schools" ("name") VALUES ('Roziy');
    `);
    await queryRunner.query(`
      CREATE TABLE "filials" (
        "id" SERIAL PRIMARY KEY,
        "school_id" integer NOT NULL REFERENCES "schools"("id") ON DELETE CASCADE,
        "name" varchar(120) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_filials_school_name" UNIQUE ("school_id", "name")
      );
      INSERT INTO "filials" ("school_id", "name")
      SELECT "id", 'Asosiy filial' FROM "schools" WHERE "name" = 'Roziy';
    `);
    await queryRunner.query(`
      CREATE TABLE "teachers" (
        "id" SERIAL PRIMARY KEY,
        "user_id" integer NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE CASCADE,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
      INSERT INTO "teachers" ("user_id")
      SELECT "id" FROM "users" WHERE "role" = 'teacher'
      ON CONFLICT ("user_id") DO NOTHING;
    `);
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_school_groups_teacher";
      ALTER TABLE "school_groups" DROP CONSTRAINT IF EXISTS "school_groups_teacher_id_fkey";
      ALTER TABLE "school_groups" RENAME COLUMN "teacher_id" TO "legacy_teacher_user_id";
      ALTER TABLE "school_groups" DROP COLUMN "school_name";
      ALTER TABLE "school_groups" ADD COLUMN "teacher_id" integer;
      UPDATE "school_groups" g
        SET "teacher_id" = t."id"
        FROM "teachers" t
        WHERE t."user_id" = g."legacy_teacher_user_id";
      ALTER TABLE "school_groups" DROP COLUMN "legacy_teacher_user_id";
      ALTER TABLE "school_groups" ALTER COLUMN "teacher_id" SET NOT NULL;
      ALTER TABLE "school_groups" ADD CONSTRAINT "FK_school_groups_teacher"
        FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE RESTRICT;
      ALTER TABLE "school_groups" ADD COLUMN "filial_id" integer;
      UPDATE "school_groups" g
        SET "filial_id" = f."id"
        FROM "filials" f JOIN "schools" s ON s."id" = f."school_id"
        WHERE f."name" = 'Asosiy filial' AND s."name" = 'Roziy';
      ALTER TABLE "school_groups" ALTER COLUMN "filial_id" SET NOT NULL;
      ALTER TABLE "school_groups" ADD CONSTRAINT "FK_school_groups_filial"
        FOREIGN KEY ("filial_id") REFERENCES "filials"("id") ON DELETE RESTRICT;
      CREATE INDEX "IDX_school_groups_teacher" ON "school_groups"("teacher_id");
      CREATE INDEX "IDX_school_groups_filial" ON "school_groups"("filial_id");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_school_groups_filial";
      DROP INDEX IF EXISTS "IDX_school_groups_teacher";
      ALTER TABLE "school_groups" DROP CONSTRAINT IF EXISTS "FK_school_groups_filial";
      ALTER TABLE "school_groups" DROP CONSTRAINT IF EXISTS "FK_school_groups_teacher";
      ALTER TABLE "school_groups" ADD COLUMN "legacy_teacher_user_id" integer;
      UPDATE "school_groups" g
        SET "legacy_teacher_user_id" = t."user_id"
        FROM "teachers" t
        WHERE t."id" = g."teacher_id";
      ALTER TABLE "school_groups" DROP COLUMN "teacher_id";
      ALTER TABLE "school_groups" RENAME COLUMN "legacy_teacher_user_id" TO "teacher_id";
      ALTER TABLE "school_groups" ADD COLUMN "school_name" varchar(100) NOT NULL DEFAULT 'Roziy';
      ALTER TABLE "school_groups" ADD CONSTRAINT "school_groups_teacher_id_fkey"
        FOREIGN KEY ("teacher_id") REFERENCES "users"("id") ON DELETE RESTRICT;
      ALTER TABLE "school_groups" DROP COLUMN "filial_id";
      CREATE INDEX "IDX_school_groups_teacher" ON "school_groups"("teacher_id");
      DROP TABLE "teachers";
      DROP TABLE "filials";
      DROP TABLE "schools";
    `);
  }
}
