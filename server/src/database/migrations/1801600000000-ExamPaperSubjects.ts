import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Varaq fanlarini ro'yxatdagi nomga keltiradi (harf registri farqi guruh fani bilan mos kelmasligiga olib kelardi). */
const SUBJECTS = [
  'Ingliz tili', 'IELTS', 'Matematika', 'Fizika', 'Kimyo', 'Biologiya', 'Tarix', 'Huquq',
  'Ona tili va adabiyoti', 'Rus tili va adabiyoti', 'Turk tili',
];

export class ExamPaperSubjects1801600000000 implements MigrationInterface {
  name = 'ExamPaperSubjects1801600000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    for (const subject of SUBJECTS) {
      await queryRunner.query(
        `UPDATE exam_papers SET subject = $1 WHERE lower(btrim(subject)) = lower($1) AND subject <> $1`,
        [subject],
      );
    }
  }

  async down(): Promise<void> {
    // Ma'lumotni normallashtirish, qaytarilmaydi.
  }
}
