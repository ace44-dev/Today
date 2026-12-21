import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * HR: sinov muddati va maosh sozlamalari.
 * - hr_pay_settings: 3 qatlam (umumiy → lavozim → xodim). Pastdagi qatlam yuqoridagini bosadi, NULL = "meros olinadi".
 * - hr_probations: sinov davrlari (har qayta urinish yangi davr).
 * - hr_probation_payments: sinov kunlik to'lovlari (avans). Ishga olinsa birinchi oy oyligidan ushlab qolinadi.
 */
export class HrProbation1806500000000 implements MigrationInterface {
  name = 'HrProbation1806500000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS hr_pay_settings (
        id serial PRIMARY KEY,
        scope varchar(10) NOT NULL CHECK (scope IN ('global','position','employee')),
        ref_id int,
        monthly_salary numeric(12,2) CHECK (monthly_salary >= 0),
        probation_days int CHECK (probation_days BETWEEN 1 AND 60),
        probation_daily_pay numeric(12,2) CHECK (probation_daily_pay >= 0),
        test_question_count int CHECK (test_question_count BETWEEN 1 AND 100),
        pass_percent int CHECK (pass_percent BETWEEN 1 AND 100),
        max_retries int CHECK (max_retries BETWEEN 0 AND 10),
        updated_by int REFERENCES users(id) ON DELETE SET NULL,
        updated_at timestamptz NOT NULL DEFAULT now(),
        CHECK ((scope = 'global') = (ref_id IS NULL))
      )`);
    await q.query(`CREATE UNIQUE INDEX IF NOT EXISTS hr_pay_settings_uq ON hr_pay_settings (scope, COALESCE(ref_id, 0))`);
    await q.query(`
      INSERT INTO hr_pay_settings (scope, probation_days, probation_daily_pay, test_question_count, pass_percent, max_retries)
      VALUES ('global', 7, 50000, 5, 80, 2)
      ON CONFLICT DO NOTHING`);

    await q.query(`
      CREATE TABLE IF NOT EXISTS hr_probations (
        id serial PRIMARY KEY,
        employee_id int NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        round int NOT NULL,
        start_date date NOT NULL,
        days int NOT NULL CHECK (days > 0),
        daily_pay numeric(12,2) NOT NULL CHECK (daily_pay >= 0),
        status varchar(10) NOT NULL DEFAULT 'active' CHECK (status IN ('active','hired','left','failed')),
        ended_at timestamptz,
        note varchar(300),
        created_by int REFERENCES users(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (employee_id, round)
      )`);
    await q.query(`CREATE UNIQUE INDEX IF NOT EXISTS hr_probations_active_uq ON hr_probations (employee_id) WHERE status = 'active'`);

    await q.query(`
      CREATE TABLE IF NOT EXISTS hr_probation_payments (
        id serial PRIMARY KEY,
        probation_id int NOT NULL REFERENCES hr_probations(id) ON DELETE CASCADE,
        employee_id int NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        work_date date NOT NULL,
        amount numeric(12,2) NOT NULL CHECK (amount >= 0),
        paid_at timestamptz,
        paid_by int REFERENCES users(id) ON DELETE SET NULL,
        deducted_month date,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (probation_id, work_date)
      )`);
    await q.query(`CREATE INDEX IF NOT EXISTS hr_probation_payments_emp_idx ON hr_probation_payments (employee_id)`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS hr_probation_payments`);
    await q.query(`DROP TABLE IF EXISTS hr_probations`);
    await q.query(`DROP TABLE IF EXISTS hr_pay_settings`);
  }
}
