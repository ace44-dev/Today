import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Muallif panelida «Barcha varaqlar» sahifasi olib tashlandi: har varaq o'z imtihon sahifasida ko'rinishi uchun
 * formati bo'lishi kerak. Eski varaqlarda fan «matem» kabi yozilgan va format bo'sh qolgan.
 */
export class ExamPaperBackfill1801900000000 implements MigrationInterface {
  name = 'ExamPaperBackfill1801900000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`UPDATE exam_papers SET subject = 'Matematika' WHERE lower(subject) LIKE 'matem%' AND subject <> 'Matematika'`);
    await queryRunner.query(
      `UPDATE exam_papers SET format = 'school-test'
       WHERE format IS NULL AND subject IN ('Matematika', 'Fizika', 'Kimyo', 'Biologiya', 'Tarix', 'Huquq')`);
  }

  async down(): Promise<void> {
    // Ma'lumotni tuzatish: qaytarilmaydi.
  }
}
