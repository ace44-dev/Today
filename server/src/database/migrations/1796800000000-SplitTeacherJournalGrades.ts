import type { MigrationInterface, QueryRunner } from 'typeorm';

export class SplitTeacherJournalGrades1796800000000 implements MigrationInterface {
  name = 'SplitTeacherJournalGrades1796800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "lesson_journal_entries" RENAME COLUMN "grade" TO "lesson_grade";
      ALTER TABLE "lesson_journal_entries"
        ADD COLUMN "homework_grade" smallint CHECK ("homework_grade" IS NULL OR "homework_grade" BETWEEN 1 AND 5),
        ADD COLUMN "conduct_grade" smallint CHECK ("conduct_grade" IS NULL OR "conduct_grade" BETWEEN 1 AND 5);
      UPDATE "lesson_journal_entries"
      SET "conduct_grade" = CASE "discipline"
        WHEN 'good' THEN 5
        WHEN 'warning' THEN 3
        WHEN 'issue' THEN 2
      END;
      ALTER TABLE "lesson_journal_entries" DROP COLUMN "discipline";
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "lesson_journal_entries"
        ADD COLUMN "discipline" varchar(16) NOT NULL DEFAULT 'good'
          CHECK ("discipline" IN ('good', 'warning', 'issue'));
      UPDATE "lesson_journal_entries"
      SET "discipline" = CASE
        WHEN "conduct_grade" >= 4 THEN 'good'
        WHEN "conduct_grade" = 3 THEN 'warning'
        WHEN "conduct_grade" <= 2 THEN 'issue'
        ELSE 'good'
      END;
      ALTER TABLE "lesson_journal_entries"
        DROP COLUMN "homework_grade",
        DROP COLUMN "conduct_grade",
        RENAME COLUMN "lesson_grade" TO "grade";
    `);
  }
}
