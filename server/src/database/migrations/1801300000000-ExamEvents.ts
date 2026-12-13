import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Guruh imtihoni: muallif varag'i guruhga tayinlanadi (`exam_events`, varaq tayinlash paytida qotiriladi),
 * har a'zo uchun alohida topshirish yozuvi (`exam_sittings`). Planshetga `paper` rejimi qo'shiladi.
 */
export class ExamEvents1801300000000 implements MigrationInterface {
  name = 'ExamEvents1801300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "exam_events" (
        "id" SERIAL PRIMARY KEY,
        "paper_id" integer REFERENCES "exam_papers"("id") ON DELETE SET NULL,
        "group_id" integer NOT NULL REFERENCES "groups"("id") ON DELETE CASCADE,
        "title" varchar(160) NOT NULL,
        "kind" varchar(12) NOT NULL,
        "subject" varchar(100) NOT NULL,
        "exam_date" date NOT NULL,
        "time_limit_min" smallint CHECK ("time_limit_min" IS NULL OR "time_limit_min" BETWEEN 1 AND 600),
        "paper_snapshot" jsonb NOT NULL,
        "status" varchar(8) NOT NULL DEFAULT 'open' CHECK ("status" IN ('open', 'closed')),
        "created_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX "UQ_exam_events_paper_group_date" ON "exam_events" ("paper_id", "group_id", "exam_date") WHERE "paper_id" IS NOT NULL;
      CREATE INDEX "IDX_exam_events_date" ON "exam_events" ("exam_date");
      CREATE TABLE "exam_sittings" (
        "id" SERIAL PRIMARY KEY,
        "event_id" integer NOT NULL REFERENCES "exam_events"("id") ON DELETE CASCADE,
        "student_id" uuid NOT NULL REFERENCES "student_intakes"("id") ON DELETE CASCADE,
        "status" varchar(12) NOT NULL DEFAULT 'waiting' CHECK ("status" IN ('waiting', 'in_progress', 'submitted', 'absent')),
        "question_order" jsonb,
        "answers" jsonb,
        "score" integer,
        "max_score" integer,
        "section_scores" jsonb,
        "ended" varchar(10) CHECK ("ended" IS NULL OR "ended" IN ('completed', 'time')),
        "tablet_id" smallint,
        "started_at" timestamptz,
        "deadline_at" timestamptz,
        "submitted_at" timestamptz,
        UNIQUE ("event_id", "student_id")
      );
      CREATE INDEX "IDX_exam_sittings_student" ON "exam_sittings" ("student_id");
      ALTER TABLE "exam_tablets" DROP CONSTRAINT IF EXISTS "exam_tablets_mode_check";
      ALTER TABLE "exam_tablets" ADD CONSTRAINT "exam_tablets_mode_check" CHECK ("mode" IS NULL OR "mode" IN ('placement', 'cefr', 'paper'));
      ALTER TABLE "exam_tablets" ADD COLUMN "sitting_id" integer REFERENCES "exam_sittings"("id") ON DELETE SET NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "exam_tablets" SET student_id = NULL, student_name = NULL, subject = NULL, mode = NULL, cefr = NULL, phase = NULL, started_at = NULL, sitting_id = NULL WHERE mode = 'paper';
      ALTER TABLE "exam_tablets" DROP COLUMN IF EXISTS "sitting_id";
      ALTER TABLE "exam_tablets" DROP CONSTRAINT IF EXISTS "exam_tablets_mode_check";
      ALTER TABLE "exam_tablets" ADD CONSTRAINT "exam_tablets_mode_check" CHECK ("mode" IS NULL OR "mode" IN ('placement', 'cefr'));
      DROP TABLE IF EXISTS "exam_sittings", "exam_events";
    `);
  }
}
