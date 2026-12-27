import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Davomat nazorati: 7 daqiqalik ogohlantirish, kelmaganlar bilan bog'lanish izohi (+KPI) va
 * darsning yarmidan ko'piga kechikish ("kech qoldi" belgilangan vaqt).
 */
export class AttendanceContact1812500000000 implements MigrationInterface {
  name = 'AttendanceContact1812500000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE attendance_settings
        ADD COLUMN IF NOT EXISTS warn_minutes integer NOT NULL DEFAULT 7,
        ADD COLUMN IF NOT EXISTS contact_minutes integer NOT NULL DEFAULT 20;
      ALTER TABLE lesson_journal_entries
        ADD COLUMN IF NOT EXISTS late_marked_at timestamptz,
        ADD COLUMN IF NOT EXISTS contact_note varchar(500),
        ADD COLUMN IF NOT EXISTS contact_by integer REFERENCES users(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS contact_at timestamptz;
      INSERT INTO kpi_rules (key, role, label, hint, amount, active, sort, kind, min_percent) VALUES
        ('absence_contact', 'manager', 'Kelmagan öquvçi bilan boğlaniş',
         'Davomat olinganidan keyin belgilangan daqiqa içida kelmagan öquvçi (yoki ota-onasi) bilan gaplaşib izoh yozsa. Izohsiz KPI yöq.', 500, false, 22, 'auto', 0)
      ON CONFLICT (key) DO NOTHING;
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DELETE FROM kpi_entries WHERE rule_key = 'absence_contact'`);
    await q.query(`DELETE FROM kpi_rules WHERE key = 'absence_contact'`);
    await q.query(`ALTER TABLE lesson_journal_entries DROP COLUMN IF EXISTS contact_at, DROP COLUMN IF EXISTS contact_by, DROP COLUMN IF EXISTS contact_note, DROP COLUMN IF EXISTS late_marked_at`);
    await q.query(`ALTER TABLE attendance_settings DROP COLUMN IF EXISTS contact_minutes, DROP COLUMN IF EXISTS warn_minutes`);
  }
}
