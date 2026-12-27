import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Hamkor boti (@todayhamkorbot): hamkor Telegram hisobiga bog'lanadi va hamyondagi pulni so'raydi
 * (naqd yoki karta). So'rov kassirga boradi; hamyon qoldig'i 0 bo'lganda yopiladi.
 */
export class PartnerBot1813400000000 implements MigrationInterface {
  name = 'PartnerBot1813400000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE sales_partners ADD COLUMN IF NOT EXISTS telegram_user_id varchar(32)`);
    await q.query(`CREATE UNIQUE INDEX IF NOT EXISTS sales_partners_telegram_uq ON sales_partners (telegram_user_id) WHERE telegram_user_id IS NOT NULL`);
    await q.query(`
      CREATE TABLE IF NOT EXISTS sales_partner_payouts (
        id serial PRIMARY KEY,
        partner_id integer NOT NULL REFERENCES sales_partners(id) ON DELETE CASCADE,
        method varchar(8) NOT NULL CHECK (method IN ('cash', 'card')),
        card varchar(16),
        amount integer NOT NULL CHECK (amount > 0),
        status varchar(8) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done')),
        created_at timestamptz NOT NULL DEFAULT now(),
        closed_at timestamptz,
        CHECK (method = 'cash' OR card ~ '^[0-9]{16}$')
      )`);
    // Bir hamkorda bir vaqtda bitta ochiq so'rov.
    await q.query(`CREATE UNIQUE INDEX IF NOT EXISTS sales_partner_payouts_open_uq ON sales_partner_payouts (partner_id) WHERE status = 'open'`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS sales_partner_payouts`);
    await q.query(`DROP INDEX IF EXISTS sales_partners_telegram_uq`);
    await q.query(`ALTER TABLE sales_partners DROP COLUMN IF EXISTS telegram_user_id`);
  }
}
