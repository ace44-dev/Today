import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Planshetlar olib tashlandi: test examiner yoki menejer kabinetida ochiladi.
 * `assigned` holati endi yo'q (planshetga yuborilgan, boshlanmagan test navbatga qaytadi).
 */
export class RemoveExamTablets1797500000000 implements MigrationInterface {
  name = 'RemoveExamTablets1797500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "student_intakes"
      SET "exam_status" = CASE WHEN jsonb_array_length("test_results") > 0 THEN 'completed' ELSE 'waiting' END,
          "test_subject" = NULL, "test_questions" = NULL
      WHERE "exam_status" = 'assigned'
    `);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_student_intakes_active_tablet"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "exam_tablets"`);
    await queryRunner.query(`
      ALTER TABLE "student_intakes"
        DROP CONSTRAINT IF EXISTS "CHK_student_intakes_tablet_number",
        DROP CONSTRAINT IF EXISTS "CHK_student_intakes_exam_status",
        DROP COLUMN IF EXISTS "tablet_number",
        ADD CONSTRAINT "CHK_student_intakes_exam_status"
          CHECK ("exam_status" IN ('waiting', 'in_progress', 'completed'))
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "exam_tablets" (
        "tablet_number" smallint PRIMARY KEY CHECK ("tablet_number" BETWEEN 1 AND 5),
        "last_seen_at" timestamptz NOT NULL
      )
    `);
    await queryRunner.query(`
      ALTER TABLE "student_intakes"
        DROP CONSTRAINT "CHK_student_intakes_exam_status",
        ADD "tablet_number" smallint,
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
  }
}
