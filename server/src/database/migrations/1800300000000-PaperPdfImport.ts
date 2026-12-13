import type { MigrationInterface, QueryRunner } from 'typeorm';

/** PDF dan AI orqali savol import qilish: savolda tekshiruv belgisi/ishonch/sahifa, varaqda import holati. */
export class PaperPdfImport1800300000000 implements MigrationInterface {
  name = 'PaperPdfImport1800300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "exam_section_questions"
        ADD COLUMN IF NOT EXISTS "needs_review" boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "confidence" real,
        ADD COLUMN IF NOT EXISTS "source_page" smallint;
      ALTER TABLE "exam_papers"
        ADD COLUMN IF NOT EXISTS "import_status" varchar(12) CHECK ("import_status" IN ('processing', 'done', 'failed')),
        ADD COLUMN IF NOT EXISTS "import_progress" varchar(60),
        ADD COLUMN IF NOT EXISTS "import_error" text,
        ADD COLUMN IF NOT EXISTS "source_name" varchar(255);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "exam_papers" DROP COLUMN IF EXISTS "source_name", DROP COLUMN IF EXISTS "import_error",
        DROP COLUMN IF EXISTS "import_progress", DROP COLUMN IF EXISTS "import_status";
      ALTER TABLE "exam_section_questions" DROP COLUMN IF EXISTS "source_page", DROP COLUMN IF EXISTS "confidence", DROP COLUMN IF EXISTS "needs_review";
    `);
  }
}
