import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Xodimlarga foizsiz kredit: sozlamalar, kredit/so'rovlar, oylikdan ushlash daftari va amallar jurnali.
 * Bir xodimda bir vaqtda faqat bitta tugallanmagan kredit bo'ladi.
 */
export class EmployeeCredits1811100000000 implements MigrationInterface {
  name = 'EmployeeCredits1811100000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS credit_settings (
        id int PRIMARY KEY CHECK (id = 1),
        disabled_roles text[] NOT NULL DEFAULT '{publisher,yurist}',
        min_tenure_months int NOT NULL DEFAULT 3 CHECK (min_tenure_months >= 0),
        min_score int NOT NULL DEFAULT 50 CHECK (min_score BETWEEN 0 AND 100),
        max_months int NOT NULL DEFAULT 6 CHECK (max_months BETWEEN 1 AND 36),
        max_multiplier numeric(4,2) NOT NULL DEFAULT 3 CHECK (max_multiplier > 0),
        weights jsonb NOT NULL DEFAULT '{"tenure":30,"discipline":25,"attendance":20,"kpi":25,"retention":20}',
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`INSERT INTO credit_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS credit_loans (
        id serial PRIMARY KEY,
        user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        filial_id int REFERENCES filials(id) ON DELETE SET NULL,
        amount numeric(14,0) NOT NULL CHECK (amount > 0),
        months int NOT NULL CHECK (months BETWEEN 1 AND 36),
        first_month char(7),
        reason text NOT NULL DEFAULT '',
        status varchar(12) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'active', 'paid', 'rejected', 'cancelled')),
        score int,
        basis numeric(14,0) NOT NULL DEFAULT 0,
        limit_amount numeric(14,0) NOT NULL DEFAULT 0,
        snapshot jsonb,
        requested_amount numeric(14,0) NOT NULL,
        decided_by int REFERENCES users(id) ON DELETE SET NULL,
        decided_at timestamptz,
        decision_note text,
        disbursed_by int REFERENCES users(id) ON DELETE SET NULL,
        disbursed_at timestamptz,
        disbursed_method varchar(5) CHECK (disbursed_method IN ('cash', 'card')),
        closed_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS credit_one_open_idx ON credit_loans (user_id) WHERE status IN ('pending', 'approved', 'active')`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS credit_loans_status_idx ON credit_loans (status)`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS credit_repayments (
        id serial PRIMARY KEY,
        loan_id int NOT NULL REFERENCES credit_loans(id) ON DELETE CASCADE,
        month char(7) NOT NULL,
        amount numeric(14,0) NOT NULL CHECK (amount > 0),
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (loan_id, month)
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS credit_events (
        id serial PRIMARY KEY,
        loan_id int NOT NULL REFERENCES credit_loans(id) ON DELETE CASCADE,
        actor_id int REFERENCES users(id) ON DELETE SET NULL,
        action text NOT NULL,
        note text,
        at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS credit_events_loan_idx ON credit_events (loan_id)`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS credit_events; DROP TABLE IF EXISTS credit_repayments; DROP TABLE IF EXISTS credit_loans; DROP TABLE IF EXISTS credit_settings`);
  }
}
