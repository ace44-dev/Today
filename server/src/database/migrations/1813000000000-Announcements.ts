import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Rahbariyat e'lonlari: xodimlar, o'quvchilar yoki hammaga; bitta filial yoki hamma filial; o'qiganlar jurnali. */
export class Announcements1813000000000 implements MigrationInterface {
  name = 'Announcements1813000000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS announcements (
        id serial PRIMARY KEY,
        title varchar(160) NOT NULL,
        body text NOT NULL,
        audience varchar(16) NOT NULL CHECK (audience IN ('staff', 'students', 'all')),
        roles text[],
        filial_id integer REFERENCES filials(id) ON DELETE CASCADE,
        created_by integer REFERENCES users(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz
      )`);
    await q.query(`CREATE INDEX IF NOT EXISTS announcements_live_idx ON announcements (created_at DESC) WHERE deleted_at IS NULL`);
    await q.query(`
      CREATE TABLE IF NOT EXISTS announcement_reads (
        announcement_id integer NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
        user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        read_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (announcement_id, user_id)
      )`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS announcement_reads`);
    await q.query(`DROP TABLE IF EXISTS announcements`);
  }
}
