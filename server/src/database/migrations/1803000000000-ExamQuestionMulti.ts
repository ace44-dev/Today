import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Imtihon savollariga "multi" turi qo'shiladi (bir nechta to'g'ri variant, masalan IELTS "choose TWO letters").
 * To'g'ri variantlar `answer` ustunida "0,2" ko'rinishida saqlanadi, yangi ustun kerak emas.
 */
export class ExamQuestionMulti1803000000000 implements MigrationInterface {
  name = 'ExamQuestionMulti1803000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE exam_section_questions DROP CONSTRAINT IF EXISTS exam_section_questions_kind_check`);
    await queryRunner.query(`ALTER TABLE exam_section_questions ADD CONSTRAINT exam_section_questions_kind_check CHECK (kind IN ('mcq', 'short', 'open', 'multi'))`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`UPDATE exam_section_questions SET kind = 'open', options = NULL, answer = NULL WHERE kind = 'multi'`);
    await queryRunner.query(`ALTER TABLE exam_section_questions DROP CONSTRAINT IF EXISTS exam_section_questions_kind_check`);
    await queryRunner.query(`ALTER TABLE exam_section_questions ADD CONSTRAINT exam_section_questions_kind_check CHECK (kind IN ('mcq', 'short', 'open'))`);
  }
}
