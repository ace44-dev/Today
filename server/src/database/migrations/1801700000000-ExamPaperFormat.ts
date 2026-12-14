import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Varaqqa `format` ustuni: muallif paneli sahifalari (Maktab fanlari, SAT, CEFR/IELTS...) shu bo'yicha ajratadi.
 * Mavjud varaqlar bo'limlari va faniga qarab taxminan to'ldiriladi, aniqlanmaganlari bo'sh qoladi.
 */
export class ExamPaperFormat1801700000000 implements MigrationInterface {
  name = 'ExamPaperFormat1801700000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "exam_papers" ADD COLUMN "format" varchar(40)`);
    await queryRunner.query(`
      UPDATE exam_papers p SET format = 'cefr-ielts'
      WHERE EXISTS (SELECT 1 FROM exam_sections s WHERE s.paper_id = p.id AND s.skill IN ('listening', 'writing', 'speaking'))
        AND p.subject IN ('Ingliz tili', 'IELTS')`);
    await queryRunner.query(`
      UPDATE exam_papers SET format = 'school-test'
      WHERE format IS NULL AND subject IN ('Matematika', 'Fizika', 'Kimyo', 'Biologiya', 'Tarix', 'Huquq')`);
    await queryRunner.query(`
      UPDATE exam_papers SET format = 'humanities'
      WHERE format IS NULL AND subject IN ('Ona tili va adabiyoti', 'Rus tili va adabiyoti')`);
    await queryRunner.query(`CREATE INDEX "IDX_exam_papers_format" ON "exam_papers" ("format")`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "exam_papers" DROP COLUMN "format"`);
  }
}
