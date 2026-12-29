import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * E'lon turi va vaqti: imtihon, tadbir yoki yig'ilish uchun kun, soat va joy; o'quvchilarga bitta yoki bir nechta
 * guruh bo'yicha yuborish; o'sha kuni ertalab bir marta eslatma (reminded_at).
 */
export class AnnouncementEvents1814600000000 implements MigrationInterface {
  name = 'AnnouncementEvents1814600000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE announcements
        ADD COLUMN IF NOT EXISTS kind varchar(12) NOT NULL DEFAULT 'note',
        ADD COLUMN IF NOT EXISTS event_at timestamptz,
        ADD COLUMN IF NOT EXISTS place varchar(160),
        ADD COLUMN IF NOT EXISTS group_ids int[],
        ADD COLUMN IF NOT EXISTS reminded_at timestamptz;
      ALTER TABLE announcements DROP CONSTRAINT IF EXISTS announcements_kind_check;
      ALTER TABLE announcements ADD CONSTRAINT announcements_kind_check
        CHECK (kind IN ('note', 'exam', 'event', 'meeting') AND (kind = 'note' OR event_at IS NOT NULL));
      CREATE INDEX IF NOT EXISTS announcements_event_idx ON announcements (event_at) WHERE event_at IS NOT NULL AND deleted_at IS NULL;
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`
      DROP INDEX IF EXISTS announcements_event_idx;
      ALTER TABLE announcements DROP CONSTRAINT IF EXISTS announcements_kind_check;
      ALTER TABLE announcements DROP COLUMN IF EXISTS reminded_at, DROP COLUMN IF EXISTS group_ids, DROP COLUMN IF EXISTS place,
        DROP COLUMN IF EXISTS event_at, DROP COLUMN IF EXISTS kind;
    `);
  }
}
