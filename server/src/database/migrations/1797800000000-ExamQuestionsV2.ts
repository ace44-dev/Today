import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Savol tuzuvchi paneli (PRD): har fan 4 daraja × 10 savol.
 * - exam_questions.level 1–4 ga kengaytiriladi
 * - Har savolga 4 ta javob varianti (options) va to'g'ri javob indeksi (correct_index)
 * - groups.level ham 1–4 (4-darajani topshirgan o'quvchi uchun guruh bo'lishi uchun)
 */
export class ExamQuestionsV21797800000000 implements MigrationInterface {
  name = 'ExamQuestionsV21797800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "exam_questions"
        DROP CONSTRAINT IF EXISTS "exam_questions_level_check",
        DROP CONSTRAINT IF EXISTS "CHK_exam_questions_level",
        ADD COLUMN IF NOT EXISTS "options" jsonb,
        ADD COLUMN IF NOT EXISTS "correct_index" smallint,
        ADD CONSTRAINT "exam_questions_level_check" CHECK ("level" BETWEEN 1 AND 4)
    `);
    await queryRunner.query(`
      ALTER TABLE "groups"
        DROP CONSTRAINT IF EXISTS "groups_level_check",
        DROP CONSTRAINT IF EXISTS "CHK_groups_level",
        ADD CONSTRAINT "groups_level_check" CHECK ("level" BETWEEN 1 AND 4)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`UPDATE "exam_questions" SET "level" = 3 WHERE "level" = 4`);
    await queryRunner.query(`UPDATE "groups" SET "level" = 3 WHERE "level" = 4`);
    await queryRunner.query(`
      ALTER TABLE "exam_questions"
        DROP CONSTRAINT IF EXISTS "exam_questions_level_check",
        DROP COLUMN IF EXISTS "options",
        DROP COLUMN IF EXISTS "correct_index",
        ADD CONSTRAINT "exam_questions_level_check" CHECK ("level" BETWEEN 1 AND 3)
    `);
    await queryRunner.query(`
      ALTER TABLE "groups"
        DROP CONSTRAINT IF EXISTS "groups_level_check",
        ADD CONSTRAINT "groups_level_check" CHECK ("level" BETWEEN 1 AND 3)
    `);
  }
}
