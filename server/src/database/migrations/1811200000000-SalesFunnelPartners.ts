import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sotuv: "Kelishildi, gaplashilmadi" (missed) va "Markazga keldi" (visited) holatlari, qo'shimcha telefon,
 * hamkorlik dasturi (hamkorlar, ularning puli) va sotuv sozlamalari (jarima, hamkor puli).
 */
export class SalesFunnelPartners1811200000000 implements MigrationInterface {
  name = 'SalesFunnelPartners1811200000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE sales_leads DROP CONSTRAINT IF EXISTS sales_leads_status_check`);
    await q.query(`ALTER TABLE sales_leads ADD CONSTRAINT sales_leads_status_check
      CHECK (status IN ('new', 'no_answer', 'callback', 'interested', 'visit_planned', 'missed', 'visited', 'enrolled', 'rejected'))`);
    await q.query(`ALTER TABLE sales_calls DROP CONSTRAINT IF EXISTS sales_calls_result_check`);
    await q.query(`ALTER TABLE sales_calls ADD CONSTRAINT sales_calls_result_check
      CHECK (result IN ('no_answer', 'callback', 'interested', 'visit_planned', 'visited', 'rejected', 'note'))`);

    await q.query(`
      CREATE TABLE IF NOT EXISTS sales_partners (
        id serial PRIMARY KEY,
        kind varchar(10) NOT NULL CHECK (kind IN ('student', 'staff', 'outside')),
        user_id integer REFERENCES users(id) ON DELETE SET NULL,
        student_id uuid,
        full_name varchar(160) NOT NULL,
        phone varchar(30),
        phone_digits varchar(20),
        about text,
        slug varchar(40) NOT NULL UNIQUE,
        status varchar(12) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted')),
        is_active boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await q.query(`CREATE UNIQUE INDEX IF NOT EXISTS sales_partners_user_uq ON sales_partners (user_id) WHERE user_id IS NOT NULL`);
    await q.query(`CREATE UNIQUE INDEX IF NOT EXISTS sales_partners_student_uq ON sales_partners (student_id) WHERE student_id IS NOT NULL`);

    await q.query(`ALTER TABLE sales_leads ADD COLUMN IF NOT EXISTS extra_phone varchar(30)`);
    await q.query(`ALTER TABLE sales_leads ADD COLUMN IF NOT EXISTS extra_phone_digits varchar(20)`);
    await q.query(`ALTER TABLE sales_leads ADD COLUMN IF NOT EXISTS partner_id integer REFERENCES sales_partners(id) ON DELETE SET NULL`);
    await q.query(`ALTER TABLE sales_leads ADD COLUMN IF NOT EXISTS visited_at timestamptz`);
    await q.query(`ALTER TABLE sales_leads ADD COLUMN IF NOT EXISTS missed_for timestamptz`);
    await q.query(`CREATE INDEX IF NOT EXISTS sales_leads_partner_idx ON sales_leads (partner_id) WHERE partner_id IS NOT NULL`);

    await q.query(`
      CREATE TABLE IF NOT EXISTS sales_partner_rewards (
        id serial PRIMARY KEY,
        partner_id integer NOT NULL REFERENCES sales_partners(id) ON DELETE CASCADE,
        lead_id integer NOT NULL UNIQUE REFERENCES sales_leads(id) ON DELETE CASCADE,
        amount integer NOT NULL CHECK (amount > 0),
        created_at timestamptz NOT NULL DEFAULT now(),
        paid_at timestamptz,
        paid_by integer REFERENCES users(id) ON DELETE SET NULL,
        method varchar(10) CHECK (method IN ('cash', 'card'))
      )
    `);

    await q.query(`
      CREATE TABLE IF NOT EXISTS sales_settings (
        id integer PRIMARY KEY CHECK (id = 1),
        missed_grace_min integer NOT NULL DEFAULT 60 CHECK (missed_grace_min BETWEEN 5 AND 1440),
        missed_fine integer NOT NULL DEFAULT 0 CHECK (missed_fine >= 0),
        partner_reward integer NOT NULL DEFAULT 0 CHECK (partner_reward >= 0),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await q.query(`INSERT INTO sales_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING`);

    await q.query(`
      INSERT INTO kpi_rules (key, role, label, hint, kind, amount, active, sort)
      VALUES ('sales_enrolled_partner', 'sales', 'Sotuv: hamkor lidi o‘quvchi bo‘ldi',
              'Hamkor havolasidan kelgan lid birinchi oyni to‘liq to‘laganda (oddiy liddan kamroq)', 'auto', 0, false, 901)
      ON CONFLICT (key) DO NOTHING
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DELETE FROM kpi_rules WHERE key = 'sales_enrolled_partner'`);
    await q.query(`DROP TABLE IF EXISTS sales_settings`);
    await q.query(`DROP TABLE IF EXISTS sales_partner_rewards`);
    await q.query(`ALTER TABLE sales_leads DROP COLUMN IF EXISTS missed_for`);
    await q.query(`ALTER TABLE sales_leads DROP COLUMN IF EXISTS visited_at`);
    await q.query(`ALTER TABLE sales_leads DROP COLUMN IF EXISTS partner_id`);
    await q.query(`ALTER TABLE sales_leads DROP COLUMN IF EXISTS extra_phone_digits`);
    await q.query(`ALTER TABLE sales_leads DROP COLUMN IF EXISTS extra_phone`);
    await q.query(`DROP TABLE IF EXISTS sales_partners`);
    await q.query(`UPDATE sales_leads SET status = 'callback' WHERE status IN ('missed', 'visited')`);
    await q.query(`DELETE FROM sales_calls WHERE result = 'visited'`);
    await q.query(`ALTER TABLE sales_calls DROP CONSTRAINT IF EXISTS sales_calls_result_check`);
    await q.query(`ALTER TABLE sales_calls ADD CONSTRAINT sales_calls_result_check
      CHECK (result IN ('no_answer', 'callback', 'interested', 'visit_planned', 'rejected', 'note'))`);
    await q.query(`ALTER TABLE sales_leads DROP CONSTRAINT IF EXISTS sales_leads_status_check`);
    await q.query(`ALTER TABLE sales_leads ADD CONSTRAINT sales_leads_status_check
      CHECK (status IN ('new', 'no_answer', 'callback', 'interested', 'visit_planned', 'enrolled', 'rejected'))`);
  }
}
