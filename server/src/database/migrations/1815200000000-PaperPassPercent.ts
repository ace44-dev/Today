import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Xodimlar imtihon varag'ida o'tish foizi (savol tuzuvchi belgilaydi) va urinishdagi nusxasi.
 *  Ilgari bitta umumiy foiz (hr_pay_settings.exam_min_percent) ishlatilardi: mavjud xodim varaqlari va urinishlarga o'sha qiymat yoziladi. */
export class PaperPassPercent1815200000000 implements MigrationInterface {
  name = 'PaperPassPercent1815200000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE exam_papers ADD COLUMN IF NOT EXISTS pass_percent int CHECK (pass_percent BETWEEN 1 AND 100)`);
    await q.query(`ALTER TABLE hr_exam_attempts ADD COLUMN IF NOT EXISTS pass_percent int CHECK (pass_percent BETWEEN 1 AND 100)`);
    await q.query(`UPDATE exam_papers SET pass_percent = s.exam_min_percent
                     FROM hr_pay_settings s WHERE s.scope = 'global' AND s.exam_min_percent IS NOT NULL
                      AND exam_papers.audience = 'staff' AND exam_papers.pass_percent IS NULL`);
    await q.query(`UPDATE hr_exam_attempts a SET pass_percent = p.pass_percent FROM exam_papers p
                    WHERE p.id = a.paper_id AND a.pass_percent IS NULL AND NOT a.practice`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE hr_exam_attempts DROP COLUMN IF EXISTS pass_percent`);
    await q.query(`ALTER TABLE exam_papers DROP COLUMN IF EXISTS pass_percent`);
  }
}
