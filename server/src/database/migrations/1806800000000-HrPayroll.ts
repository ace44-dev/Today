import type { MigrationInterface, QueryRunner } from 'typeorm';

/** HR: ta'til so'rovlari va oylik hisob (tabel asosida). */
export class HrPayroll1806800000000 implements MigrationInterface {
  name = 'HrPayroll1806800000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS hr_leave_requests (
        id serial PRIMARY KEY,
        employee_id int NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        kind varchar(16) NOT NULL CHECK (kind IN ('vacation','sick','day_off','unpaid')),
        date_from date NOT NULL,
        date_to date NOT NULL,
        reason varchar(300),
        status varchar(12) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','cancelled')),
        decided_by int REFERENCES users(id) ON DELETE SET NULL,
        decided_at timestamptz,
        decision_note varchar(300),
        created_at timestamptz NOT NULL DEFAULT now(),
        CHECK (date_to >= date_from)
      );
      CREATE INDEX IF NOT EXISTS idx_hr_leave_emp ON hr_leave_requests (employee_id, date_from, date_to);
      CREATE INDEX IF NOT EXISTS idx_hr_leave_status ON hr_leave_requests (status);

      CREATE TABLE IF NOT EXISTS hr_payroll (
        id serial PRIMARY KEY,
        employee_id int NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        month char(7) NOT NULL,
        base numeric(14,0) NOT NULL DEFAULT 0,
        planned_days int NOT NULL DEFAULT 0,
        present_days int NOT NULL DEFAULT 0,
        paid_leave_days int NOT NULL DEFAULT 0,
        unpaid_leave_days int NOT NULL DEFAULT 0,
        absent_days int NOT NULL DEFAULT 0,
        late_min int NOT NULL DEFAULT 0,
        day_rate numeric(14,0) NOT NULL DEFAULT 0,
        absent_deduction numeric(14,0) NOT NULL DEFAULT 0,
        unpaid_deduction numeric(14,0) NOT NULL DEFAULT 0,
        probation_deduction numeric(14,0) NOT NULL DEFAULT 0,
        adjustments_total numeric(14,0) NOT NULL DEFAULT 0,
        net numeric(14,0) NOT NULL DEFAULT 0,
        status varchar(10) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','paid')),
        approved_by int REFERENCES users(id) ON DELETE SET NULL,
        approved_at timestamptz,
        paid_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (employee_id, month)
      );
      CREATE INDEX IF NOT EXISTS idx_hr_payroll_month ON hr_payroll (month);

      CREATE TABLE IF NOT EXISTS hr_payroll_adjustments (
        id serial PRIMARY KEY,
        payroll_id int NOT NULL REFERENCES hr_payroll(id) ON DELETE CASCADE,
        kind varchar(10) NOT NULL CHECK (kind IN ('bonus','deduction')),
        amount numeric(14,0) NOT NULL CHECK (amount > 0),
        note varchar(200) NOT NULL,
        created_by int REFERENCES users(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS hr_payroll_adjustments; DROP TABLE IF EXISTS hr_payroll; DROP TABLE IF EXISTS hr_leave_requests;`);
  }
}
