import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * HR testlari "varaq" ko'rinishida: har bölim uchun bir nechta test (varaq), har birida o'z savollari, davomiyligi va
 * o'tish foizi. Xodimga bölimidagi nashr qilingan varaqlardan biri tasodifiy tushadi. Eski umumiy bank bölim uchun bitta varaqqa aylantiriladi.
 */
export class HrTestPapers1807000000000 implements MigrationInterface {
  name = 'HrTestPapers1807000000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS hr_test_papers (
        id serial PRIMARY KEY,
        department_id int NOT NULL REFERENCES hr_departments(id) ON DELETE CASCADE,
        title varchar(160) NOT NULL,
        description text,
        status varchar(10) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
        duration_min int CHECK (duration_min BETWEEN 1 AND 240),
        pass_percent int CHECK (pass_percent BETWEEN 1 AND 100),
        question_count int CHECK (question_count BETWEEN 1 AND 100),
        created_by int REFERENCES users(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS hr_test_papers_dep_idx ON hr_test_papers (department_id, status);

      ALTER TABLE hr_test_questions ADD COLUMN IF NOT EXISTS paper_id int REFERENCES hr_test_papers(id) ON DELETE CASCADE;
      ALTER TABLE hr_test_questions ADD COLUMN IF NOT EXISTS sort_order int NOT NULL DEFAULT 0;
      ALTER TABLE hr_test_questions ADD COLUMN IF NOT EXISTS image_url text;
      ALTER TABLE hr_test_questions ADD COLUMN IF NOT EXISTS explanation text;
      CREATE INDEX IF NOT EXISTS hr_test_questions_paper_idx ON hr_test_questions (paper_id, sort_order);

      INSERT INTO hr_test_papers (department_id, title, status)
        SELECT DISTINCT department_id, 'Umumiy savollar banki', 'published' FROM hr_test_questions WHERE paper_id IS NULL;
      UPDATE hr_test_questions q SET paper_id = p.id
        FROM hr_test_papers p WHERE q.paper_id IS NULL AND p.department_id = q.department_id AND p.title = 'Umumiy savollar banki';

      ALTER TABLE hr_tests ADD COLUMN IF NOT EXISTS paper_id int REFERENCES hr_test_papers(id) ON DELETE SET NULL;
      ALTER TABLE hr_tests ADD COLUMN IF NOT EXISTS paper_title varchar(160);
      ALTER TABLE hr_tests ADD COLUMN IF NOT EXISTS duration_min int;
      CREATE INDEX IF NOT EXISTS hr_tests_paper_idx ON hr_tests (paper_id);
    `);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE hr_tests DROP COLUMN IF EXISTS duration_min, DROP COLUMN IF EXISTS paper_title, DROP COLUMN IF EXISTS paper_id;
      ALTER TABLE hr_test_questions DROP COLUMN IF EXISTS explanation, DROP COLUMN IF EXISTS image_url, DROP COLUMN IF EXISTS sort_order, DROP COLUMN IF EXISTS paper_id;
      DROP TABLE IF EXISTS hr_test_papers;
    `);
  }
}
