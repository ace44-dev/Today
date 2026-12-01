import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddExamQueueAndTablets1796200000000 implements MigrationInterface {
  name = 'AddExamQueueAndTablets1796200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "student_intakes"
        ADD "exam_status" text NOT NULL DEFAULT 'waiting',
        ADD "tablet_number" smallint,
        ADD "test_subject" text,
        ADD CONSTRAINT "CHK_student_intakes_exam_status"
          CHECK ("exam_status" IN ('waiting', 'assigned', 'in_progress', 'completed')),
        ADD CONSTRAINT "CHK_student_intakes_tablet_number"
          CHECK ("tablet_number" IS NULL OR "tablet_number" BETWEEN 1 AND 5)
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_student_intakes_active_tablet"
      ON "student_intakes" ("tablet_number")
      WHERE "tablet_number" IS NOT NULL AND "exam_status" IN ('assigned', 'in_progress')
    `);
    await queryRunner.query(`
      CREATE TABLE "exam_tablets" (
        "tablet_number" smallint PRIMARY KEY CHECK ("tablet_number" BETWEEN 1 AND 5),
        "last_seen_at" timestamptz NOT NULL
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "exam_tablets"');
    await queryRunner.query('DROP INDEX "IDX_student_intakes_active_tablet"');
    await queryRunner.query(`
      ALTER TABLE "student_intakes"
        DROP CONSTRAINT "CHK_student_intakes_tablet_number",
        DROP CONSTRAINT "CHK_student_intakes_exam_status",
        DROP COLUMN "test_subject",
        DROP COLUMN "tablet_number",
        DROP COLUMN "exam_status"
    `);
  }
}
