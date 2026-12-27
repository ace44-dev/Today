import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sotuv: umumiy lid bazasi.
 * - Lid hech kimga avtomatik biriktirilmaydi: hamma sotuvchi umumiy bazani ko'radi, kim tezroq ishlasa o'shaniki.
 * - "Uchrashuv belgilandi" bo'lsa lid shu sotuvchiga qulflanadi (`locked_at`); 10 kun ichida markazda
 *   ro'yxatdan o'tmasa umumiy bazaga qaytadi. Qo'lda kiritilgan lid kiritgan sotuvchiniki.
 * - "Markazga keldi" statusi olib tashlandi: kelganini servis menejer (qabul) belgilaydi.
 */
export class SalesPool1812200000000 implements MigrationInterface {
  name = 'SalesPool1812200000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE sales_leads
        ADD COLUMN IF NOT EXISTS locked_at timestamptz,
        ADD COLUMN IF NOT EXISTS visit_filial_id integer REFERENCES filials(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS callback_by integer REFERENCES users(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS last_call_at timestamptz,
        ADD COLUMN IF NOT EXISTS last_call_by integer REFERENCES users(id) ON DELETE SET NULL`);
    await q.query(`UPDATE sales_leads SET status = 'visit_planned' WHERE status = 'visited'`);
    await q.query(`UPDATE sales_calls SET result = 'visit_planned' WHERE result = 'visited'`);
    await q.query(`ALTER TABLE sales_leads DROP CONSTRAINT IF EXISTS sales_leads_status_check`);
    await q.query(`ALTER TABLE sales_leads ADD CONSTRAINT sales_leads_status_check CHECK (status IN ('new', 'no_answer', 'callback', 'interested', 'visit_planned', 'missed', 'enrolled', 'rejected'))`);
    await q.query(`ALTER TABLE sales_calls DROP CONSTRAINT IF EXISTS sales_calls_result_check`);
    await q.query(`ALTER TABLE sales_calls ADD CONSTRAINT sales_calls_result_check CHECK (result IN ('no_answer', 'callback', 'interested', 'visit_planned', 'rejected', 'note', 'released'))`);
    // Avtomatik taqsimlangan eski lidlar umumiy bazaga qaytadi; uchrashuv belgilangan va qo'lda kiritilganlar egasida qoladi.
    await q.query(`UPDATE sales_leads SET locked_at = coalesce(callback_at, updated_at) WHERE status = 'visit_planned' AND assignee_id IS NOT NULL AND student_id IS NULL`);
    await q.query(`UPDATE sales_leads SET callback_by = assignee_id WHERE callback_at IS NOT NULL AND assignee_id IS NOT NULL`);
    await q.query(`UPDATE sales_leads SET assignee_id = NULL WHERE student_id IS NULL AND source <> 'manual' AND status <> 'visit_planned'`);
    await q.query(`CREATE INDEX IF NOT EXISTS sales_leads_pool_idx ON sales_leads (status) WHERE assignee_id IS NULL AND student_id IS NULL`);
    await q.query(`CREATE INDEX IF NOT EXISTS sales_leads_locked_idx ON sales_leads (locked_at) WHERE locked_at IS NOT NULL`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX IF EXISTS sales_leads_locked_idx`);
    await q.query(`DROP INDEX IF EXISTS sales_leads_pool_idx`);
    await q.query(`UPDATE sales_calls SET result = 'note' WHERE result = 'released'`);
    await q.query(`ALTER TABLE sales_calls DROP CONSTRAINT IF EXISTS sales_calls_result_check`);
    await q.query(`ALTER TABLE sales_calls ADD CONSTRAINT sales_calls_result_check CHECK (result IN ('no_answer', 'callback', 'interested', 'visit_planned', 'visited', 'rejected', 'note'))`);
    await q.query(`ALTER TABLE sales_leads DROP CONSTRAINT IF EXISTS sales_leads_status_check`);
    await q.query(`ALTER TABLE sales_leads ADD CONSTRAINT sales_leads_status_check CHECK (status IN ('new', 'no_answer', 'callback', 'interested', 'visit_planned', 'missed', 'visited', 'enrolled', 'rejected'))`);
    await q.query(`ALTER TABLE sales_leads DROP COLUMN IF EXISTS last_call_by, DROP COLUMN IF EXISTS last_call_at, DROP COLUMN IF EXISTS callback_by,
                   DROP COLUMN IF EXISTS visit_filial_id, DROP COLUMN IF EXISTS locked_at`);
  }
}
