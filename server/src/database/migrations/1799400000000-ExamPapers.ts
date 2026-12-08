import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Imtihon varaqlari (savol tuzuvchi paneli): mock / oraliq / yakuniy imtihonlar.
 * Varaq → bo'limlar (umumiy, listening, reading, writing, speaking) → savollar.
 * Qabul (daraja aniqlash) savollari alohida `exam_questions` jadvalida qoladi.
 */
export class ExamPapers1799400000000 implements MigrationInterface {
  name = 'ExamPapers1799400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "exam_papers" (
        "id" SERIAL PRIMARY KEY,
        "kind" varchar(12) NOT NULL CHECK ("kind" IN ('mock', 'midterm', 'final', 'other')),
        "title" varchar(160) NOT NULL,
        "subject" varchar(100) NOT NULL,
        "description" text NOT NULL DEFAULT '',
        "duration_min" smallint,
        "status" varchar(10) NOT NULL DEFAULT 'draft' CHECK ("status" IN ('draft', 'published', 'archived')),
        "created_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX "IDX_exam_papers_kind" ON "exam_papers" ("kind", "subject");
      CREATE TABLE "exam_sections" (
        "id" SERIAL PRIMARY KEY,
        "paper_id" integer NOT NULL REFERENCES "exam_papers"("id") ON DELETE CASCADE,
        "position" smallint NOT NULL,
        "skill" varchar(12) NOT NULL DEFAULT 'general' CHECK ("skill" IN ('general', 'listening', 'reading', 'writing', 'speaking')),
        "title" varchar(160) NOT NULL DEFAULT '',
        "instructions" text NOT NULL DEFAULT '',
        "passage" text NOT NULL DEFAULT '',
        "audio_url" text,
        "duration_min" smallint
      );
      CREATE INDEX "IDX_exam_sections_paper" ON "exam_sections" ("paper_id", "position");
      CREATE TABLE "exam_section_questions" (
        "id" SERIAL PRIMARY KEY,
        "section_id" integer NOT NULL REFERENCES "exam_sections"("id") ON DELETE CASCADE,
        "position" smallint NOT NULL,
        "kind" varchar(6) NOT NULL DEFAULT 'mcq' CHECK ("kind" IN ('mcq', 'short', 'open')),
        "prompt" text NOT NULL,
        "options" jsonb,
        "correct_index" smallint,
        "answer" text,
        "points" smallint NOT NULL DEFAULT 1
      );
      CREATE INDEX "IDX_exam_section_questions_section" ON "exam_section_questions" ("section_id", "position");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "exam_section_questions", "exam_sections", "exam_papers"`);
  }
}
