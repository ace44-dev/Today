import type { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1760000000000 implements MigrationInterface {
  name = 'InitialSchema1760000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "users" (
        "id" SERIAL PRIMARY KEY,
        "full_name" VARCHAR(150) NOT NULL,
        "email" VARCHAR(255) UNIQUE,
        "phone" VARCHAR(30),
        "password_hash" VARCHAR(255) NOT NULL,
        "role" VARCHAR(20) NOT NULL DEFAULT 'student'
          CHECK ("role" IN ('admin', 'student')),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "courses" (
        "id" SERIAL PRIMARY KEY,
        "title" VARCHAR(150) NOT NULL,
        "slug" VARCHAR(180) NOT NULL UNIQUE,
        "description" TEXT NOT NULL,
        "category" VARCHAR(100) NOT NULL,
        "price" NUMERIC(12, 2) NOT NULL CHECK ("price" >= 0),
        "duration_weeks" INTEGER NOT NULL CHECK ("duration_weeks" > 0),
        "is_active" BOOLEAN NOT NULL DEFAULT true,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "course_schedules" (
        "id" SERIAL PRIMARY KEY,
        "course_id" INTEGER NOT NULL,
        "day_of_week" SMALLINT NOT NULL
          CHECK ("day_of_week" BETWEEN 1 AND 7),
        "start_time" TIME NOT NULL,
        "end_time" TIME NOT NULL,
        "room" VARCHAR(100),
        CONSTRAINT "CHK_schedule_time"
          CHECK ("end_time" > "start_time"),
        CONSTRAINT "FK_schedule_course"
          FOREIGN KEY ("course_id") REFERENCES "courses"("id")
          ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "applications" (
        "id" SERIAL PRIMARY KEY,
        "course_id" INTEGER NOT NULL,
        "user_id" INTEGER,
        "full_name" VARCHAR(150) NOT NULL,
        "phone" VARCHAR(30) NOT NULL,
        "type" VARCHAR(20) NOT NULL
          CHECK ("type" IN ('course', 'trial')),
        "status" VARCHAR(20) NOT NULL DEFAULT 'new'
          CHECK ("status" IN ('new', 'contacted', 'accepted', 'rejected')),
        "message" TEXT,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "FK_application_course"
          FOREIGN KEY ("course_id") REFERENCES "courses"("id")
          ON DELETE RESTRICT,
        CONSTRAINT "FK_application_user"
          FOREIGN KEY ("user_id") REFERENCES "users"("id")
          ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_courses_active"
      ON "courses" ("is_active")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_applications_status_created"
      ON "applications" ("status", "created_at")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_applications_course"
      ON "applications" ("course_id")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_applications_course"`);
    await queryRunner.query(`DROP INDEX "IDX_applications_status_created"`);
    await queryRunner.query(`DROP INDEX "IDX_courses_active"`);
    await queryRunner.query(`DROP TABLE "applications"`);
    await queryRunner.query(`DROP TABLE "course_schedules"`);
    await queryRunner.query(`DROP TABLE "courses"`);
    await queryRunner.query(`DROP TABLE "users"`);
  }
}
