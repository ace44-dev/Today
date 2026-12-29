import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * O'qituvchi mavzuni o'zi qayta o'tganda (assignee = 'teacher') support bo'lmaydi: eski cheklov "o'tildi" holatini
 * faqat support bilan ruxsat berardi va "Qayta o'tdim" xato berardi.
 */
export class RetakeDoneByTeacher1814400000000 implements MigrationInterface {
  name = 'RetakeDoneByTeacher1814400000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE makeup_lessons DROP CONSTRAINT IF EXISTS makeup_lessons_check;
      ALTER TABLE makeup_lessons ADD CONSTRAINT makeup_lessons_check CHECK (
        status = 'cancelled' OR assignee = 'teacher' OR ((status IN ('assigned', 'done')) = (support_teacher_id IS NOT NULL)));
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE makeup_lessons DROP CONSTRAINT IF EXISTS makeup_lessons_check;
      ALTER TABLE makeup_lessons ADD CONSTRAINT makeup_lessons_check CHECK (
        ((status IN ('assigned', 'done')) = (support_teacher_id IS NOT NULL)) OR status = 'cancelled');
    `);
  }
}
