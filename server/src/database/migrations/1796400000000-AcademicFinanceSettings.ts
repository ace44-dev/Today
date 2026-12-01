import type { MigrationInterface, QueryRunner } from 'typeorm';
import { EXAM_QUESTION_SEED } from '../seed/exam-questions.seed.js';

export class AcademicFinanceSettings1796400000000 implements MigrationInterface {
  name = 'AcademicFinanceSettings1796400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Test savollari banki
    await queryRunner.query(`
      CREATE TABLE "exam_questions" (
        "id" SERIAL PRIMARY KEY,
        "subject" varchar(100) NOT NULL,
        "level" smallint NOT NULL CHECK ("level" BETWEEN 1 AND 3),
        "position" integer NOT NULL DEFAULT 0,
        "prompt" text NOT NULL,
        "answer" text NOT NULL,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_exam_questions_subject_level" ON "exam_questions" ("subject", "level")`);
    for (const [subject, level, position, prompt, answer] of EXAM_QUESTION_SEED) {
      await queryRunner.query(
        `INSERT INTO "exam_questions" ("subject", "level", "position", "prompt", "answer")
         VALUES ($1, $2, $3, $4, $5)`,
        [subject, level, position, prompt, answer],
      );
    }

    // Sinflar (o'quv xonalari)
    await queryRunner.query(`
      CREATE TABLE "rooms" (
        "id" SERIAL PRIMARY KEY,
        "name" varchar(100) NOT NULL UNIQUE,
        "capacity" integer NOT NULL DEFAULT 20 CHECK ("capacity" > 0),
        "note" text NOT NULL DEFAULT '',
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      ALTER TABLE "groups"
        ADD "room_id" integer REFERENCES "rooms"("id") ON DELETE SET NULL
    `);

    // Moliya
    await queryRunner.query(`
      CREATE TABLE "payments" (
        "id" SERIAL PRIMARY KEY,
        "student_id" uuid NOT NULL REFERENCES "student_intakes"("id") ON DELETE RESTRICT,
        "group_id" integer REFERENCES "groups"("id") ON DELETE SET NULL,
        "amount" numeric(14, 2) NOT NULL CHECK ("amount" > 0),
        "method" varchar(20) NOT NULL DEFAULT 'cash'
          CHECK ("method" IN ('cash', 'card', 'transfer')),
        "paid_at" date NOT NULL DEFAULT current_date,
        "note" text NOT NULL DEFAULT '',
        "created_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_payments_paid_at" ON "payments" ("paid_at")`);
    await queryRunner.query(`CREATE INDEX "IDX_payments_student" ON "payments" ("student_id")`);

    await queryRunner.query(`
      CREATE TABLE "expenses" (
        "id" SERIAL PRIMARY KEY,
        "category" varchar(100) NOT NULL,
        "amount" numeric(14, 2) NOT NULL CHECK ("amount" > 0),
        "spent_at" date NOT NULL DEFAULT current_date,
        "note" text NOT NULL DEFAULT '',
        "created_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_expenses_spent_at" ON "expenses" ("spent_at")`);

    // Sozlamalar
    await queryRunner.query(`
      CREATE TABLE "settings" (
        "key" varchar(60) PRIMARY KEY,
        "value" text NOT NULL,
        "updated_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "settings"`);
    await queryRunner.query(`DROP TABLE "expenses"`);
    await queryRunner.query(`DROP TABLE "payments"`);
    await queryRunner.query(`ALTER TABLE "groups" DROP COLUMN "room_id"`);
    await queryRunner.query(`DROP TABLE "rooms"`);
    await queryRunner.query(`DROP TABLE "exam_questions"`);
  }
}
