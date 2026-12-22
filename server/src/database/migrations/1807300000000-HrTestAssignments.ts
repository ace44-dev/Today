import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Imtihonchi yoki HR xodimga aniq test varag'ini tayinlaydi ("Imtihon boshlaş"). Xodim Mini App'da uni topshiradi. */
export class HrTestAssignments1807300000000 implements MigrationInterface {
  name = 'HrTestAssignments1807300000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE hr_tests DROP CONSTRAINT IF EXISTS hr_tests_kind_check;
      ALTER TABLE hr_tests ADD CONSTRAINT hr_tests_kind_check CHECK (kind IN ('probation', 'periodic', 'assigned'));
      CREATE TABLE IF NOT EXISTS hr_test_assignments (
        id serial PRIMARY KEY,
        employee_id int NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        paper_id int NOT NULL REFERENCES hr_test_papers(id) ON DELETE CASCADE,
        assigned_by int REFERENCES users(id) ON DELETE SET NULL,
        status varchar(12) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'started', 'cancelled')),
        test_id int REFERENCES hr_tests(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS hr_test_assignments_pending_uq ON hr_test_assignments (employee_id) WHERE status = 'pending';
      CREATE INDEX IF NOT EXISTS hr_test_assignments_paper_idx ON hr_test_assignments (paper_id);
    `);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`
      DROP TABLE IF EXISTS hr_test_assignments;
      DELETE FROM hr_tests WHERE kind = 'assigned';
      ALTER TABLE hr_tests DROP CONSTRAINT IF EXISTS hr_tests_kind_check;
      ALTER TABLE hr_tests ADD CONSTRAINT hr_tests_kind_check CHECK (kind IN ('probation', 'periodic'));
    `);
  }
}
