import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Yozma (ochiq) javoblarni imtihonchi baholaydi: har ochiq savol uchun ball `manual_scores` da (savol id → ball),
 * hali baholanmagan topshirishlar `needs_grading` bilan belgilanadi.
 */
export class ExamSittingGrading1803100000000 implements MigrationInterface {
  name = 'ExamSittingGrading1803100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE exam_sittings ADD COLUMN IF NOT EXISTS manual_scores jsonb`);
    await queryRunner.query(`ALTER TABLE exam_sittings ADD COLUMN IF NOT EXISTS needs_grading boolean NOT NULL DEFAULT false`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE exam_sittings DROP COLUMN IF EXISTS needs_grading`);
    await queryRunner.query(`ALTER TABLE exam_sittings DROP COLUMN IF EXISTS manual_scores`);
  }
}
