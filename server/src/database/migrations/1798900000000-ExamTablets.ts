import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Imtihon planshetlari (1–5) holati serverda: qaysi qurilma ishlatayotgani (`device_id`, `last_seen`)
 * va unga biriktirilgan test (`student_id`, fan, rejim, bosqich). Qatorlar doim 5 ta.
 */
export class ExamTablets1798900000000 implements MigrationInterface {
  name = 'ExamTablets1798900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "exam_tablets" (
        "id" smallint PRIMARY KEY CHECK ("id" BETWEEN 1 AND 5),
        "device_id" varchar(64),
        "last_seen" timestamptz,
        "student_id" uuid REFERENCES "student_intakes"("id") ON DELETE SET NULL,
        "student_name" varchar(180),
        "subject" varchar(100),
        "mode" varchar(12) CHECK ("mode" IS NULL OR "mode" IN ('placement', 'cefr')),
        "cefr" varchar(2),
        "phase" varchar(8) CHECK ("phase" IS NULL OR "phase" IN ('test', 'psych', 'done')),
        "started_at" timestamptz
      )
    `);
    await queryRunner.query(`INSERT INTO "exam_tablets" ("id") SELECT generate_series(1, 5)`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_exam_tablets_student" ON "exam_tablets" ("student_id") WHERE "student_id" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "exam_tablets"`);
  }
}
