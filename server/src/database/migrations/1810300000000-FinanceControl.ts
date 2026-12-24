import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Pul nazorati:
 * - `owner_covers`: menejer yoki moliyachi kasal bo'lsa, hamkasbi uning guruhlarini vaqtincha yuritadi (sana oralig'i bilan).
 * - `cash_handovers`: naqd pulni topshirish daftari (moliyachi → bosh moliyachi / superadmin), qabul qiluvchi tasdiqlaydi.
 * - `salary_payouts`: avans va oylik berish (har tiyin: kimga, qancha, naqd/karta, kim berdi). Bekor qilinsa ham saqlanadi.
 * - `users.can_pay_salary`: oylik va avans berish huquqi (filialda bitta moliyachiga).
 * - `expenses.method`: xarajat naqd yoki kartadan to'langan (kassa qoldig'i uchun).
 * - `cash_settings.start_date`: kassa hisobi shu kundan boshlanadi (oldingi to'lovlar qoldiqqa kirmaydi).
 * - KPI qoidasi `accountant_cover_payment`: hamkasbi o'rniga to'lov olgan moliyachiga, har to'lov uchun.
 */
export class FinanceControl1810300000000 implements MigrationInterface {
  name = 'FinanceControl1810300000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS owner_covers (
        id serial PRIMARY KEY,
        role varchar(20) NOT NULL CHECK (role IN ('manager', 'accountant')),
        filial_id integer REFERENCES filials(id) ON DELETE CASCADE,
        absent_user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        cover_user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        date_from date NOT NULL,
        date_to date NOT NULL,
        reason varchar(300),
        created_by integer REFERENCES users(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        cancelled_at timestamptz,
        CHECK (date_to >= date_from),
        CHECK (absent_user_id <> cover_user_id)
      );
      CREATE INDEX IF NOT EXISTS owner_covers_cover_idx ON owner_covers (cover_user_id) WHERE cancelled_at IS NULL;

      CREATE TABLE IF NOT EXISTS cash_handovers (
        id serial PRIMARY KEY,
        filial_id integer REFERENCES filials(id) ON DELETE SET NULL,
        from_user_id integer NOT NULL REFERENCES users(id),
        to_user_id integer NOT NULL REFERENCES users(id),
        amount numeric(14,2) NOT NULL CHECK (amount > 0),
        note varchar(300),
        status varchar(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'rejected')),
        created_at timestamptz NOT NULL DEFAULT now(),
        decided_at timestamptz,
        decided_by integer REFERENCES users(id),
        decision_note varchar(300),
        CHECK (from_user_id <> to_user_id)
      );
      CREATE INDEX IF NOT EXISTS cash_handovers_from_idx ON cash_handovers (from_user_id);
      CREATE INDEX IF NOT EXISTS cash_handovers_to_idx ON cash_handovers (to_user_id);

      CREATE TABLE IF NOT EXISTS salary_payouts (
        id serial PRIMARY KEY,
        filial_id integer REFERENCES filials(id) ON DELETE SET NULL,
        user_id integer NOT NULL REFERENCES users(id),
        month char(7) NOT NULL,
        kind varchar(10) NOT NULL CHECK (kind IN ('advance', 'salary')),
        amount numeric(14,2) NOT NULL CHECK (amount > 0),
        method varchar(10) NOT NULL CHECK (method IN ('cash', 'card')),
        note varchar(300),
        paid_by integer NOT NULL REFERENCES users(id),
        created_at timestamptz NOT NULL DEFAULT now(),
        cancelled_at timestamptz,
        cancelled_by integer REFERENCES users(id),
        cancel_reason varchar(300)
      );
      CREATE INDEX IF NOT EXISTS salary_payouts_user_month_idx ON salary_payouts (user_id, month);
      CREATE INDEX IF NOT EXISTS salary_payouts_paid_by_idx ON salary_payouts (paid_by);

      ALTER TABLE users ADD COLUMN IF NOT EXISTS can_pay_salary boolean NOT NULL DEFAULT false;
      ALTER TABLE expenses ADD COLUMN IF NOT EXISTS method varchar(10) NOT NULL DEFAULT 'cash' CHECK (method IN ('cash', 'card'));

      CREATE TABLE IF NOT EXISTS cash_settings (
        id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
        start_date date NOT NULL DEFAULT current_date
      );
      INSERT INTO cash_settings (id, start_date) VALUES (1, current_date) ON CONFLICT (id) DO NOTHING;

      INSERT INTO kpi_rules (key, role, label, hint, amount, active, sort, kind, levels)
      VALUES ('accountant_cover_payment', 'accountant', 'Hamkasbi o‘rniga tölov olindi',
              'Kasal yoki yöq hamkasbining guruhidan tölov qabul qilganda, har tölov uçun shu summa tölovni olgan moliyaçiga yoziladi.',
              0, false, 20, 'auto', '[]'::jsonb)
      ON CONFLICT (key) DO NOTHING;
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM kpi_entries WHERE rule_key = 'accountant_cover_payment';
      DELETE FROM kpi_rules WHERE key = 'accountant_cover_payment';
      DROP TABLE IF EXISTS cash_settings;
      ALTER TABLE expenses DROP COLUMN IF EXISTS method;
      ALTER TABLE users DROP COLUMN IF EXISTS can_pay_salary;
      DROP TABLE IF EXISTS salary_payouts;
      DROP TABLE IF EXISTS cash_handovers;
      DROP TABLE IF EXISTS owner_covers;
    `);
  }
}
