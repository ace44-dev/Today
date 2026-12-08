import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Yuridik shikoyatlar (izohlar, undirish bosqichi, va'dalar, aloqa tarixi, hujjatlar)
 * va o'qituvchi tadbirlari (rollar, band qilish, apellyatsiya) — mock'dan bazaga.
 */
export class LegalEvents1799300000000 implements MigrationInterface {
  name = 'LegalEvents1799300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "legal_cases" (
        "id" SERIAL PRIMARY KEY,
        "source" varchar(12) NOT NULL CHECK ("source" IN ('finance', 'academic', 'other')),
        "category" varchar(12) NOT NULL CHECK ("category" IN ('debt', 'refusal', 'contract', 'other')),
        "priority" varchar(8) NOT NULL DEFAULT 'normal' CHECK ("priority" IN ('normal', 'high')),
        "title" varchar(200) NOT NULL,
        "description" text NOT NULL DEFAULT '',
        "student_id" uuid,
        "student_name" varchar(150) NOT NULL,
        "group_name" varchar(200) NOT NULL DEFAULT '',
        "amount" numeric(14,2) NOT NULL DEFAULT 0,
        "status" varchar(12) NOT NULL DEFAULT 'new' CHECK ("status" IN ('new', 'in_progress', 'resolved', 'failed')),
        "created_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "created_by_name" varchar(150) NOT NULL DEFAULT '',
        "assignee_name" varchar(150),
        "outcome" varchar(12) CHECK ("outcome" IS NULL OR "outcome" IN ('paid', 'plan', 'withdrawn')),
        "recovered_amount" numeric(14,2) NOT NULL DEFAULT 0,
        "resolved_at" timestamptz,
        "bonus" numeric(14,2) NOT NULL DEFAULT 0,
        "bonus_paid_at" timestamptz,
        "stage" varchar(10) NOT NULL DEFAULT 'reminder' CHECK ("stage" IN ('reminder', 'notice', 'claim', 'court', 'settled')),
        "stage_at" timestamptz NOT NULL DEFAULT now(),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX "IDX_legal_cases_status" ON "legal_cases"("status");
      CREATE INDEX "IDX_legal_cases_student" ON "legal_cases"("student_id");
      CREATE TABLE "legal_case_notes" (
        "id" SERIAL PRIMARY KEY,
        "case_id" integer NOT NULL REFERENCES "legal_cases"("id") ON DELETE CASCADE,
        "author_name" varchar(150) NOT NULL,
        "text" text NOT NULL,
        "at" timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE "legal_promises" (
        "id" SERIAL PRIMARY KEY,
        "case_id" integer NOT NULL REFERENCES "legal_cases"("id") ON DELETE CASCADE,
        "promise_date" date NOT NULL,
        "amount" numeric(14,2) NOT NULL,
        "status" varchar(8) NOT NULL DEFAULT 'pending' CHECK ("status" IN ('pending', 'kept', 'broken')),
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE "legal_contacts" (
        "id" SERIAL PRIMARY KEY,
        "case_id" integer NOT NULL REFERENCES "legal_cases"("id") ON DELETE CASCADE,
        "channel" varchar(8) NOT NULL CHECK ("channel" IN ('call', 'sms', 'visit', 'letter')),
        "result" text NOT NULL,
        "author_name" varchar(150) NOT NULL,
        "at" timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE "legal_attachments" (
        "id" SERIAL PRIMARY KEY,
        "case_id" integer NOT NULL REFERENCES "legal_cases"("id") ON DELETE CASCADE,
        "url" text NOT NULL,
        "name" varchar(200) NOT NULL DEFAULT '',
        "author_name" varchar(150) NOT NULL DEFAULT '',
        "at" timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE "events" (
        "id" SERIAL PRIMARY KEY,
        "title" varchar(200) NOT NULL,
        "description" text NOT NULL DEFAULT '',
        "event_date" date NOT NULL,
        "event_time" varchar(5) NOT NULL DEFAULT '',
        "place" varchar(200) NOT NULL DEFAULT '',
        "status" varchar(10) NOT NULL DEFAULT 'active' CHECK ("status" IN ('active', 'completed', 'cancelled')),
        "image_url" text,
        "created_by_name" varchar(150) NOT NULL DEFAULT '',
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "completed_at" timestamptz
      );
      CREATE TABLE "event_roles" (
        "id" SERIAL PRIMARY KEY,
        "event_id" integer NOT NULL REFERENCES "events"("id") ON DELETE CASCADE,
        "name" varchar(100) NOT NULL,
        "kpi" integer NOT NULL CHECK ("kpi" > 0),
        "slots" integer NOT NULL CHECK ("slots" >= 1)
      );
      CREATE TABLE "event_assignments" (
        "id" SERIAL PRIMARY KEY,
        "event_id" integer NOT NULL REFERENCES "events"("id") ON DELETE CASCADE,
        "role_id" integer NOT NULL REFERENCES "event_roles"("id") ON DELETE CASCADE,
        "teacher_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "teacher_name" varchar(150) NOT NULL,
        "taken_at" timestamptz NOT NULL DEFAULT now(),
        "attended" boolean NOT NULL DEFAULT true,
        "restored_at" timestamptz,
        CONSTRAINT "UQ_event_assignment_teacher" UNIQUE ("event_id", "teacher_id")
      );
      CREATE TABLE "event_appeals" (
        "id" SERIAL PRIMARY KEY,
        "event_id" integer NOT NULL REFERENCES "events"("id") ON DELETE CASCADE,
        "role_id" integer NOT NULL REFERENCES "event_roles"("id") ON DELETE CASCADE,
        "teacher_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "teacher_name" varchar(150) NOT NULL,
        "kind" varchar(12) NOT NULL CHECK ("kind" IN ('attendance', 'other')),
        "reason" text NOT NULL,
        "status" varchar(10) NOT NULL DEFAULT 'pending' CHECK ("status" IN ('pending', 'accepted', 'rejected')),
        "response" text NOT NULL DEFAULT '',
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "resolved_at" timestamptz,
        "resolved_by" varchar(150)
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS "event_appeals", "event_assignments", "event_roles", "events",
        "legal_attachments", "legal_contacts", "legal_promises", "legal_case_notes", "legal_cases"
    `);
  }
}
