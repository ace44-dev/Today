import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Imtihon varag'i savoliga rasm (chizma, grafik, jadval): `/uploads/...` yo'li. */
export class ExamQuestionImage1801800000000 implements MigrationInterface {
  name = 'ExamQuestionImage1801800000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE exam_section_questions ADD COLUMN IF NOT EXISTS image_url varchar(200)`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE exam_section_questions DROP COLUMN IF EXISTS image_url`);
  }
}
