import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Imtihon varaqlari kimga mo'ljallangan: o'quvchilar (standart) yoki xodimlar (HR paneli). Xodim varaqlari o'quvchi imtihon tanlovida ko'rinmaydi. */
export class ExamPapersAudience1807400000000 implements MigrationInterface {
  name = 'ExamPapersAudience1807400000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE exam_papers ADD COLUMN IF NOT EXISTS audience varchar(10) NOT NULL DEFAULT 'student';
      ALTER TABLE exam_papers DROP CONSTRAINT IF EXISTS exam_papers_audience_check;
      ALTER TABLE exam_papers ADD CONSTRAINT exam_papers_audience_check CHECK (audience IN ('student', 'staff'));
      CREATE INDEX IF NOT EXISTS exam_papers_audience_idx ON exam_papers (audience, status);
    `);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX IF EXISTS exam_papers_audience_idx; ALTER TABLE exam_papers DROP COLUMN IF EXISTS audience;`);
  }
}
