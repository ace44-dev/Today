import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * "Kredit" → "Avans / Qarz so'rovi": ball o'rniga mezonlar (jarima ulushi, KPI) va
 * tasdiqlash zanjiri Bosh moliyachi → Yoshulli (`reviewed` holati).
 */
export class AdvanceRequests1812700000000 implements MigrationInterface {
  name = 'AdvanceRequests1812700000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE credit_settings
        ADD COLUMN IF NOT EXISTS max_fine_share integer NOT NULL DEFAULT 20 CHECK (max_fine_share BETWEEN 0 AND 100),
        ADD COLUMN IF NOT EXISTS min_kpi numeric(14,2) NOT NULL DEFAULT 0`);
    await q.query(`
      ALTER TABLE credit_loans
        ADD COLUMN IF NOT EXISTS reviewed_by integer REFERENCES users(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
        ADD COLUMN IF NOT EXISTS review_note text`);
    await q.query(`ALTER TABLE credit_loans DROP CONSTRAINT IF EXISTS credit_loans_status_check`);
    await q.query(`ALTER TABLE credit_loans ADD CONSTRAINT credit_loans_status_check
      CHECK (status IN ('pending', 'reviewed', 'approved', 'active', 'paid', 'rejected', 'cancelled'))`);
    await q.query(`DROP INDEX IF EXISTS credit_one_open_idx`);
    await q.query(`CREATE UNIQUE INDEX credit_one_open_idx ON credit_loans (user_id) WHERE status IN ('pending', 'reviewed', 'approved', 'active')`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`UPDATE credit_loans SET status = 'pending' WHERE status = 'reviewed'`);
    await q.query(`DROP INDEX IF EXISTS credit_one_open_idx`);
    await q.query(`CREATE UNIQUE INDEX credit_one_open_idx ON credit_loans (user_id) WHERE status IN ('pending', 'approved', 'active')`);
    await q.query(`ALTER TABLE credit_loans DROP CONSTRAINT IF EXISTS credit_loans_status_check`);
    await q.query(`ALTER TABLE credit_loans ADD CONSTRAINT credit_loans_status_check
      CHECK (status IN ('pending', 'approved', 'active', 'paid', 'rejected', 'cancelled'))`);
    await q.query(`ALTER TABLE credit_loans DROP COLUMN IF EXISTS review_note, DROP COLUMN IF EXISTS reviewed_at, DROP COLUMN IF EXISTS reviewed_by`);
    await q.query(`ALTER TABLE credit_settings DROP COLUMN IF EXISTS min_kpi, DROP COLUMN IF EXISTS max_fine_share`);
  }
}
