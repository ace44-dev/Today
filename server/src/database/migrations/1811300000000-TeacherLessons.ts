import type { MigrationInterface, QueryRunner } from 'typeorm';

const OLD_KINDS = `'late', 'leave', 'exam', 'absent', 'course', 'early', 'break', 'no_checkout', 'permit'`;

/**
 * O'qituvchi darsi: har dars uchun "Darsni boşladim" / "Darsni tugatdim" yozuvi, joylashuv, kechikish va dars hisoboti.
 * Jarima HR oylikka `lesson` turi bo'lib kiradi (summalar umumiy sozlamada, standart bo'sh = o'chiq).
 */
export class TeacherLessons1811300000000 implements MigrationInterface {
  name = 'TeacherLessons1811300000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS teacher_lessons (
        id serial PRIMARY KEY,
        group_id integer NOT NULL REFERENCES school_groups(id) ON DELETE CASCADE,
        teacher_user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        lesson_date date NOT NULL,
        start_time time NOT NULL,
        end_time time NOT NULL,
        started_at timestamptz,
        start_lat numeric(9,6),
        start_lng numeric(9,6),
        start_distance_m integer,
        late_min integer NOT NULL DEFAULT 0 CHECK (late_min >= 0),
        missed boolean NOT NULL DEFAULT false,
        ended_at timestamptz,
        end_lat numeric(9,6),
        end_lng numeric(9,6),
        end_distance_m integer,
        end_outside boolean NOT NULL DEFAULT false,
        report_text text,
        report_photo_url text,
        report_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT teacher_lessons_slot_uq UNIQUE (group_id, lesson_date, start_time)
      )`);
    await q.query(`CREATE INDEX IF NOT EXISTS teacher_lessons_teacher_date_idx ON teacher_lessons (teacher_user_id, lesson_date)`);
    await q.query(`CREATE INDEX IF NOT EXISTS teacher_lessons_date_idx ON teacher_lessons (lesson_date)`);
    await q.query(`ALTER TABLE hr_pay_settings ADD COLUMN IF NOT EXISTS lesson_late_per_min numeric(14,2), ADD COLUMN IF NOT EXISTS lesson_outside_penalty numeric(14,2)`);
    await q.query(`ALTER TABLE hr_payroll ADD COLUMN IF NOT EXISTS lesson_late_min integer NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS lesson_fine numeric(14,2) NOT NULL DEFAULT 0`);
    await q.query(`ALTER TABLE hr_fines DROP CONSTRAINT IF EXISTS hr_fines_kind_check`);
    await q.query(`ALTER TABLE hr_fines ADD CONSTRAINT hr_fines_kind_check CHECK (kind = ANY (ARRAY[${OLD_KINDS}, 'lesson']))`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DELETE FROM hr_fines WHERE kind = 'lesson'`);
    await q.query(`ALTER TABLE hr_fines DROP CONSTRAINT IF EXISTS hr_fines_kind_check`);
    await q.query(`ALTER TABLE hr_fines ADD CONSTRAINT hr_fines_kind_check CHECK (kind = ANY (ARRAY[${OLD_KINDS}]))`);
    await q.query(`ALTER TABLE hr_payroll DROP COLUMN IF EXISTS lesson_fine, DROP COLUMN IF EXISTS lesson_late_min`);
    await q.query(`ALTER TABLE hr_pay_settings DROP COLUMN IF EXISTS lesson_outside_penalty, DROP COLUMN IF EXISTS lesson_late_per_min`);
    await q.query(`DROP TABLE IF EXISTS teacher_lessons`);
  }
}
