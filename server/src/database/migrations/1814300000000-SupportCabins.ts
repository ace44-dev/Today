import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Support va qayta o'tish:
 * - mavzu testi qayta o'tilgandan keyin yana ochiladi (urinish raqami bilan);
 * - support kabinalari (5 o'quvchigacha), dars soati va kabinasi, onlayn dars havolasi;
 * - o'quvchi support darsini tasdiqlaydi, tasdiqlab kelmasa jeton ayriladi;
 * - support o'quvchisi testdan 90%+ olsa KPI.
 */
export class SupportCabins1814300000000 implements MigrationInterface {
  name = 'SupportCabins1814300000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE topic_test_attempts ADD COLUMN IF NOT EXISTS attempt_no smallint NOT NULL DEFAULT 1;
      ALTER TABLE topic_test_attempts DROP CONSTRAINT IF EXISTS topic_test_attempts_test_id_student_id_key;
      ALTER TABLE topic_test_attempts ADD CONSTRAINT topic_test_attempts_test_student_no_key UNIQUE (test_id, student_id, attempt_no);

      ALTER TABLE rooms ADD COLUMN IF NOT EXISTS is_cabin boolean NOT NULL DEFAULT false;
      ALTER TABLE rooms ADD CONSTRAINT rooms_cabin_capacity_chk CHECK (NOT is_cabin OR (capacity BETWEEN 1 AND 5));

      ALTER TABLE makeup_lessons
        ADD COLUMN IF NOT EXISTS scheduled_hour smallint CHECK (scheduled_hour BETWEEN 0 AND 23),
        ADD COLUMN IF NOT EXISTS room_id integer REFERENCES rooms(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS online boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS meet_link varchar(300),
        ADD COLUMN IF NOT EXISTS confirm_status varchar(10) CHECK (confirm_status IN ('pending', 'yes', 'no')),
        ADD COLUMN IF NOT EXISTS confirmed_at timestamptz,
        ADD COLUMN IF NOT EXISTS attended boolean,
        ADD COLUMN IF NOT EXISTS penalty_coins integer NOT NULL DEFAULT 0;
      CREATE INDEX IF NOT EXISTS idx_makeup_lessons_slot ON makeup_lessons (scheduled_date, scheduled_hour, room_id) WHERE status = 'assigned';

      ALTER TABLE makeup_settings ADD COLUMN IF NOT EXISTS no_show_coins integer NOT NULL DEFAULT 5 CHECK (no_show_coins BETWEEN 0 AND 1000);

      INSERT INTO kpi_rules (key, role, label, hint, amount, active, sort, kind, min_percent) VALUES
        ('support_student_90', 'support_teacher', 'Öquvçi testdan 90%+ oldi',
         'Support dars ötgan öquvçi şu mavzu testidan 90% va undan yuqori natija olsa, har öquvçi uçun.', 10000, false, 40, 'auto', 0)
      ON CONFLICT (key) DO NOTHING;
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DELETE FROM kpi_entries WHERE rule_key = 'support_student_90'`);
    await q.query(`DELETE FROM kpi_rules WHERE key = 'support_student_90'`);
    await q.query(`ALTER TABLE makeup_settings DROP COLUMN IF EXISTS no_show_coins`);
    await q.query(`DROP INDEX IF EXISTS idx_makeup_lessons_slot`);
    await q.query(`ALTER TABLE makeup_lessons DROP COLUMN IF EXISTS penalty_coins, DROP COLUMN IF EXISTS attended, DROP COLUMN IF EXISTS confirmed_at,
      DROP COLUMN IF EXISTS confirm_status, DROP COLUMN IF EXISTS meet_link, DROP COLUMN IF EXISTS online, DROP COLUMN IF EXISTS room_id, DROP COLUMN IF EXISTS scheduled_hour`);
    await q.query(`ALTER TABLE rooms DROP CONSTRAINT IF EXISTS rooms_cabin_capacity_chk`);
    await q.query(`ALTER TABLE rooms DROP COLUMN IF EXISTS is_cabin`);
    await q.query(`DELETE FROM topic_test_attempts WHERE attempt_no > 1`);
    await q.query(`ALTER TABLE topic_test_attempts DROP CONSTRAINT IF EXISTS topic_test_attempts_test_student_no_key`);
    await q.query(`ALTER TABLE topic_test_attempts ADD CONSTRAINT topic_test_attempts_test_id_student_id_key UNIQUE (test_id, student_id)`);
    await q.query(`ALTER TABLE topic_test_attempts DROP COLUMN IF EXISTS attempt_no`);
  }
}
