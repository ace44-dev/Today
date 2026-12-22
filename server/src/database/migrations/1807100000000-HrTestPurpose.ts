import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * HR testlari: maqsad (ishga qabul / davriy), lavozimga biriktirish, savol turlari (variantli, qisqa javob, yozma)
 * va yozma javoblarni qo'lda baholash. Mavjud varaqlar "davriy" bo'lib qoladi.
 */
export class HrTestPurpose1807100000000 implements MigrationInterface {
  name = 'HrTestPurpose1807100000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE hr_test_papers ADD COLUMN IF NOT EXISTS purpose varchar(10) NOT NULL DEFAULT 'periodic';
      ALTER TABLE hr_test_papers DROP CONSTRAINT IF EXISTS hr_test_papers_purpose_check;
      ALTER TABLE hr_test_papers ADD CONSTRAINT hr_test_papers_purpose_check CHECK (purpose IN ('hiring','periodic'));
      ALTER TABLE hr_test_papers ADD COLUMN IF NOT EXISTS position_id int REFERENCES hr_positions(id) ON DELETE SET NULL;
      CREATE INDEX IF NOT EXISTS hr_test_papers_purpose_idx ON hr_test_papers (department_id, purpose, status);

      ALTER TABLE hr_test_questions ADD COLUMN IF NOT EXISTS kind varchar(5) NOT NULL DEFAULT 'mcq';
      ALTER TABLE hr_test_questions DROP CONSTRAINT IF EXISTS hr_test_questions_kind_check;
      ALTER TABLE hr_test_questions ADD CONSTRAINT hr_test_questions_kind_check CHECK (kind IN ('mcq','short','open'));
      ALTER TABLE hr_test_questions ADD COLUMN IF NOT EXISTS answer text;

      ALTER TABLE hr_tests DROP CONSTRAINT IF EXISTS hr_tests_status_check;
      ALTER TABLE hr_tests ADD CONSTRAINT hr_tests_status_check CHECK (status IN ('active','grading','done'));
      ALTER TABLE hr_tests ADD COLUMN IF NOT EXISTS grades jsonb;
      ALTER TABLE hr_tests ADD COLUMN IF NOT EXISTS graded_by int REFERENCES users(id) ON DELETE SET NULL;
      ALTER TABLE hr_tests ADD COLUMN IF NOT EXISTS graded_at timestamptz;
      ALTER TABLE hr_tests ADD COLUMN IF NOT EXISTS auto_correct int;
    `);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`
      UPDATE hr_tests SET status = 'done' WHERE status = 'grading';
      ALTER TABLE hr_tests DROP CONSTRAINT IF EXISTS hr_tests_status_check;
      ALTER TABLE hr_tests ADD CONSTRAINT hr_tests_status_check CHECK (status IN ('active','done'));
      ALTER TABLE hr_tests DROP COLUMN IF EXISTS auto_correct, DROP COLUMN IF EXISTS graded_at, DROP COLUMN IF EXISTS graded_by, DROP COLUMN IF EXISTS grades;
      ALTER TABLE hr_test_questions DROP COLUMN IF EXISTS answer, DROP COLUMN IF EXISTS kind;
      ALTER TABLE hr_test_papers DROP COLUMN IF EXISTS position_id, DROP COLUMN IF EXISTS purpose;
    `);
  }
}
