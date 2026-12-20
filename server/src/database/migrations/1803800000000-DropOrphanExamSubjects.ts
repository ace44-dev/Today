import { MigrationInterface, QueryRunner } from 'typeorm';

/** Qabulda (kurslar katalogida) yo'q fanlar: Fizika va Geografiya savollari o'chiriladi. Ular anketadan tanlanmaydi, test ham o'tmaydi. */
export class DropOrphanExamSubjects1803800000000 implements MigrationInterface {
  name = 'DropOrphanExamSubjects1803800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM exam_questions WHERE subject IN ('Fizika', 'Geografiya')`);
  }

  public async down(): Promise<void> {
    // O'chirilgan savollar qaytarilmaydi.
  }
}
