import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kitob pulini ikki tomon tasdiqlaydi: bergan "berdim" deydi (pending), oluvchi "oldim" (confirmed) yoki "olmadim" (rejected).
 * Qarz faqat tasdiqlangan pul bilan kamayadi. Filial pulni omborga, bosh moliyachiga yoki filial moliyachisiga bera oladi.
 * Eski yozuvlar oluvchi o'zi yozgani uchun tasdiqlangan hisoblanadi.
 */
export class BookPaymentConfirm1815000000000 implements MigrationInterface {
  name = 'BookPaymentConfirm1815000000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE bf_payments
        ADD COLUMN IF NOT EXISTS status varchar(12) NOT NULL DEFAULT 'confirmed' CHECK (status IN ('pending', 'confirmed', 'rejected')),
        ADD COLUMN IF NOT EXISTS receiver_kind varchar(20) NOT NULL DEFAULT 'warehouse' CHECK (receiver_kind IN ('warehouse', 'chief_accountant', 'accountant')),
        ADD COLUMN IF NOT EXISTS receiver_user_id integer REFERENCES users(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS decided_by integer REFERENCES users(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS decided_at timestamptz,
        ADD COLUMN IF NOT EXISTS reject_note text NOT NULL DEFAULT '';
      ALTER TABLE bf_supplier_payments
        ADD COLUMN IF NOT EXISTS status varchar(12) NOT NULL DEFAULT 'confirmed' CHECK (status IN ('pending', 'confirmed', 'rejected')),
        ADD COLUMN IF NOT EXISTS decided_by integer REFERENCES users(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS decided_at timestamptz,
        ADD COLUMN IF NOT EXISTS reject_note text NOT NULL DEFAULT '';
      CREATE INDEX IF NOT EXISTS bf_payments_pending_idx ON bf_payments (status) WHERE status = 'pending' AND voided_at IS NULL;
      CREATE INDEX IF NOT EXISTS bf_supplier_payments_pending_idx ON bf_supplier_payments (status) WHERE status = 'pending' AND voided_at IS NULL;
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`
      DROP INDEX IF EXISTS bf_payments_pending_idx;
      DROP INDEX IF EXISTS bf_supplier_payments_pending_idx;
      ALTER TABLE bf_payments DROP COLUMN IF EXISTS status, DROP COLUMN IF EXISTS receiver_kind, DROP COLUMN IF EXISTS receiver_user_id,
        DROP COLUMN IF EXISTS decided_by, DROP COLUMN IF EXISTS decided_at, DROP COLUMN IF EXISTS reject_note;
      ALTER TABLE bf_supplier_payments DROP COLUMN IF EXISTS status, DROP COLUMN IF EXISTS decided_by, DROP COLUMN IF EXISTS decided_at, DROP COLUMN IF EXISTS reject_note;
    `);
  }
}
