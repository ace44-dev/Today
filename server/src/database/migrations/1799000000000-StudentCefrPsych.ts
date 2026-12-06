import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Qabul ma'lumotlari bazaga: CEFR da'vosi, qulay dars vaqtlari (menejer),
 * CEFR skill testi natijasi va psixologik so'rovnoma javoblari (planshet).
 */
export class StudentCefrPsych1799000000000 implements MigrationInterface {
  name = 'StudentCefrPsych1799000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "student_intakes"
        ADD COLUMN IF NOT EXISTS "claimed_cefr" varchar(2)
          CHECK ("claimed_cefr" IS NULL OR "claimed_cefr" IN ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
        ADD COLUMN IF NOT EXISTS "preferred_times" text[] NOT NULL DEFAULT '{}',
        ADD COLUMN IF NOT EXISTS "cefr_outcome" jsonb,
        ADD COLUMN IF NOT EXISTS "psych_answers" jsonb,
        ADD COLUMN IF NOT EXISTS "psych_finished_at" timestamptz
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "student_intakes"
        DROP COLUMN IF EXISTS "claimed_cefr", DROP COLUMN IF EXISTS "preferred_times",
        DROP COLUMN IF EXISTS "cefr_outcome", DROP COLUMN IF EXISTS "psych_answers",
        DROP COLUMN IF EXISTS "psych_finished_at"
    `);
  }
}
