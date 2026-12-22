import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * HR: xodim testlari. Savollar bo'lim bo'yicha bankda turadi (til fanlarida daraja bilan). Test topshirilganda
 * savollar bankdan tasodifiy tanlanadi, variantlar aralashtiriladi va natija `hr_tests` da saqlanadi.
 * `test_interval_days`: davriy test oralig'i (3 qatlamli sozlama: xodim → lavozim → umumiy).
 */
export class HrTests1806600000000 implements MigrationInterface {
  name = 'HrTests1806600000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE hr_pay_settings ADD COLUMN IF NOT EXISTS test_interval_days int CHECK (test_interval_days BETWEEN 1 AND 365)`);
    await q.query(`UPDATE hr_pay_settings SET test_interval_days = 30 WHERE scope = 'global' AND test_interval_days IS NULL`);

    await q.query(`
      CREATE TABLE IF NOT EXISTS hr_test_questions (
        id serial PRIMARY KEY,
        department_id int NOT NULL REFERENCES hr_departments(id) ON DELETE CASCADE,
        level varchar(2) CHECK (level IN ('A1','A2','B1','B2','C1','C2')),
        text text NOT NULL,
        options jsonb NOT NULL,
        correct int NOT NULL CHECK (correct >= 0),
        is_active boolean NOT NULL DEFAULT true,
        created_by int REFERENCES users(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`CREATE INDEX IF NOT EXISTS hr_test_questions_dep_idx ON hr_test_questions (department_id, is_active)`);

    await q.query(`
      CREATE TABLE IF NOT EXISTS hr_tests (
        id serial PRIMARY KEY,
        employee_id int NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        kind varchar(10) NOT NULL CHECK (kind IN ('probation','periodic')),
        probation_id int REFERENCES hr_probations(id) ON DELETE SET NULL,
        status varchar(10) NOT NULL DEFAULT 'active' CHECK (status IN ('active','done')),
        items jsonb NOT NULL,
        answers jsonb,
        total int NOT NULL,
        correct_count int,
        percent int,
        level varchar(2),
        passed boolean,
        pass_percent int NOT NULL,
        started_at timestamptz NOT NULL DEFAULT now(),
        finished_at timestamptz
      )`);
    await q.query(`CREATE INDEX IF NOT EXISTS hr_tests_employee_idx ON hr_tests (employee_id, finished_at DESC)`);
    await q.query(`CREATE UNIQUE INDEX IF NOT EXISTS hr_tests_active_uq ON hr_tests (employee_id) WHERE status = 'active'`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS hr_tests`);
    await q.query(`DROP TABLE IF EXISTS hr_test_questions`);
    await q.query(`ALTER TABLE hr_pay_settings DROP COLUMN IF EXISTS test_interval_days`);
  }
}
