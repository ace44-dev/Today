import type { MigrationInterface, QueryRunner } from 'typeorm';

export class RolesExamGroups1796700000000 implements MigrationInterface {
  name = 'RolesExamGroups1796700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Foydalanuvchi rollari: admin, manager, examiner, typography, student
    // Eski (users_role_check) va o'qituvchi migratsiyasi qo'shgan (CHK_users_role)
    // cheklovlarni bitta to'liq ro'yxatga almashtiramiz.
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "users_role_check"`);
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role"`);
    await queryRunner.query(`
      ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role"
      CHECK ("role" IN ('admin', 'manager', 'examiner', 'typography', 'teacher', 'publisher', 'student'))
    `);
    await queryRunner.query(`ALTER TABLE "users" ADD "is_active" boolean NOT NULL DEFAULT true`);

    // O'quvchi holati: waiting -> testing -> tested -> grouped
    await queryRunner.query(`
      ALTER TABLE "student_intakes"
        ADD "status" varchar(20) NOT NULL DEFAULT 'waiting'
          CHECK ("status" IN ('waiting', 'testing', 'tested', 'grouped')),
        ADD "registered_by" integer,
        ADD CONSTRAINT "FK_student_intakes_registered_by"
          FOREIGN KEY ("registered_by") REFERENCES "users"("id") ON DELETE SET NULL
    `);
    await queryRunner.query(`
      UPDATE "student_intakes" SET "status" = 'tested'
      WHERE jsonb_array_length("test_results") > 0
    `);
    await queryRunner.query(`CREATE INDEX "IDX_student_intakes_status" ON "student_intakes" ("status")`);

    await queryRunner.query(`
      CREATE TABLE "groups" (
        "id" SERIAL PRIMARY KEY,
        "name" varchar(120) NOT NULL,
        "subject" varchar(100) NOT NULL,
        "level" smallint NOT NULL CHECK ("level" BETWEEN 1 AND 3),
        "capacity" integer NOT NULL DEFAULT 15 CHECK ("capacity" > 0),
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_groups_subject_level" ON "groups" ("subject", "level")`);

    await queryRunner.query(`
      CREATE TABLE "group_members" (
        "group_id" integer NOT NULL REFERENCES "groups"("id") ON DELETE CASCADE,
        "student_id" uuid NOT NULL REFERENCES "student_intakes"("id") ON DELETE CASCADE,
        "joined_at" timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY ("group_id", "student_id")
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_group_members_student" ON "group_members" ("student_id")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "group_members"`);
    await queryRunner.query(`DROP TABLE "groups"`);
    await queryRunner.query(`DROP INDEX "IDX_student_intakes_status"`);
    await queryRunner.query(`
      ALTER TABLE "student_intakes"
        DROP CONSTRAINT "FK_student_intakes_registered_by",
        DROP COLUMN "registered_by",
        DROP COLUMN "status"
    `);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "is_active"`);
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT "CHK_users_role"`);
    await queryRunner.query(`
      ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role"
      CHECK ("role" IN ('admin', 'student', 'teacher', 'publisher'))
    `);
  }
}
