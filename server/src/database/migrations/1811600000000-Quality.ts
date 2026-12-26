import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 7-blok: sifat va support.
 * - feedback_questions / feedback_responses: o'quvchi dars, support va menejer haqida so'rovnoma (Yo'q / Ha / Ha 2+).
 * - quality_settings: coin, "Ha 2+" chegarasi, support slot sig'imi.
 * - weekly_reviews / weekly_review_ai: o'qituvchi va support haftalik so'rovnomasi, AI topshiriq belgisi.
 * - support_schedules / support_bookings: support ish kunlari, soatlari va slotga yozilish.
 * - hr_pay_settings.weekly_review_penalty, hr_payroll.weekly_review_*: so'rovnoma to'ldirilmasa jarima.
 */
/** hr_fines.kind ning shu migratsiyagacha bo'lgan qiymatlari. */
const KINDS = `'late', 'leave', 'exam', 'absent', 'course', 'early', 'break', 'no_checkout', 'permit', 'lesson'`;

export class Quality1811600000000 implements MigrationInterface {
  name = 'Quality1811600000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS feedback_questions (
        id serial PRIMARY KEY,
        target varchar(16) NOT NULL CHECK (target IN ('lesson', 'support', 'manager')),
        text varchar(300) NOT NULL,
        position smallint NOT NULL DEFAULT 0,
        is_active boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS feedback_responses (
        id serial PRIMARY KEY,
        student_id integer NOT NULL REFERENCES school_students(id) ON DELETE CASCADE,
        target varchar(16) NOT NULL CHECK (target IN ('lesson', 'support', 'manager')),
        ref_id varchar(40) NOT NULL,
        subject_user_id integer REFERENCES users(id) ON DELETE SET NULL,
        answers jsonb NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (student_id, target, ref_id)
      );
      CREATE INDEX IF NOT EXISTS feedback_responses_subject_idx ON feedback_responses (subject_user_id, created_at);
      CREATE TABLE IF NOT EXISTS quality_settings (
        id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
        coin_per_survey integer NOT NULL DEFAULT 2,
        yes2_threshold_pct integer NOT NULL DEFAULT 20,
        slot_capacity integer NOT NULL DEFAULT 3,
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      INSERT INTO quality_settings (id) VALUES (1) ON CONFLICT DO NOTHING;

      CREATE TABLE IF NOT EXISTS weekly_reviews (
        id serial PRIMARY KEY,
        week_start date NOT NULL,
        reviewer_user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        student_id integer NOT NULL REFERENCES school_students(id) ON DELETE CASCADE,
        role varchar(16) NOT NULL CHECK (role IN ('teacher', 'support')),
        behaviour smallint CHECK (behaviour BETWEEN 1 AND 5),
        homework smallint CHECK (homework BETWEEN 1 AND 5),
        understanding smallint CHECK (understanding BETWEEN 1 AND 5),
        memorization smallint CHECK (memorization BETWEEN 1 AND 5),
        note varchar(500),
        submitted_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (week_start, reviewer_user_id, student_id)
      );
      CREATE INDEX IF NOT EXISTS weekly_reviews_reviewer_idx ON weekly_reviews (reviewer_user_id, week_start);
      CREATE TABLE IF NOT EXISTS weekly_review_ai (
        week_start date NOT NULL,
        reviewer_user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        tasks integer NOT NULL DEFAULT 0,
        source varchar(8) NOT NULL DEFAULT 'rule',
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (week_start, reviewer_user_id)
      );

      CREATE TABLE IF NOT EXISTS support_schedules (
        user_id integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        weekdays smallint[] NOT NULL DEFAULT '{}',
        start_hour smallint NOT NULL DEFAULT 9 CHECK (start_hour BETWEEN 0 AND 23),
        end_hour smallint NOT NULL DEFAULT 18 CHECK (end_hour BETWEEN 1 AND 24),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CHECK (end_hour > start_hour)
      );
      CREATE TABLE IF NOT EXISTS support_bookings (
        id serial PRIMARY KEY,
        support_user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        student_id integer NOT NULL REFERENCES school_students(id) ON DELETE CASCADE,
        slot_date date NOT NULL,
        slot_hour smallint NOT NULL CHECK (slot_hour BETWEEN 0 AND 23),
        status varchar(12) NOT NULL DEFAULT 'booked' CHECK (status IN ('booked', 'cancelled')),
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS support_bookings_student_slot_uq
        ON support_bookings (student_id, slot_date, slot_hour) WHERE status = 'booked';
      CREATE INDEX IF NOT EXISTS support_bookings_slot_idx ON support_bookings (support_user_id, slot_date, slot_hour);

      ALTER TABLE hr_pay_settings ADD COLUMN IF NOT EXISTS weekly_review_penalty numeric(14,2);
      ALTER TABLE hr_payroll ADD COLUMN IF NOT EXISTS weekly_review_missed integer NOT NULL DEFAULT 0;
      ALTER TABLE hr_payroll ADD COLUMN IF NOT EXISTS weekly_review_fine numeric(14,2) NOT NULL DEFAULT 0;
      ALTER TABLE hr_fines DROP CONSTRAINT IF EXISTS hr_fines_kind_check;
      ALTER TABLE hr_fines ADD CONSTRAINT hr_fines_kind_check CHECK (kind = ANY (ARRAY[${KINDS}, 'weekly_review']));
    `);
    const [{ n }] = await q.query(`SELECT count(*)::int AS n FROM feedback_questions`);
    if (n === 0) {
      await q.query(`
        INSERT INTO feedback_questions (target, text, position) VALUES
          ('lesson', 'Dars keç boşlandimi?', 1),
          ('lesson', 'Dars davomida tuşunmagan joyingiz qoldimi?', 2),
          ('lesson', 'O''qituvçi darsdan çalğidimi (telefon, boşqa iş)?', 3),
          ('support', 'Mashğulot keç boşlandimi?', 1),
          ('support', 'Mavzu tuşunarsiz qoldimi?', 2),
          ('manager', 'Menejer savolingizga javob bermay qoldimi?', 1),
          ('manager', 'Menejer bilan muomalada noqulaylik böldimi?', 2)`);
    }
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`
      DELETE FROM hr_fines WHERE kind = 'weekly_review';
      ALTER TABLE hr_fines DROP CONSTRAINT IF EXISTS hr_fines_kind_check;
      ALTER TABLE hr_fines ADD CONSTRAINT hr_fines_kind_check CHECK (kind = ANY (ARRAY[${KINDS}]));
      ALTER TABLE hr_payroll DROP COLUMN IF EXISTS weekly_review_fine;
      ALTER TABLE hr_payroll DROP COLUMN IF EXISTS weekly_review_missed;
      ALTER TABLE hr_pay_settings DROP COLUMN IF EXISTS weekly_review_penalty;
      DROP TABLE IF EXISTS support_bookings;
      DROP TABLE IF EXISTS support_schedules;
      DROP TABLE IF EXISTS weekly_review_ai;
      DROP TABLE IF EXISTS weekly_reviews;
      DROP TABLE IF EXISTS quality_settings;
      DROP TABLE IF EXISTS feedback_responses;
      DROP TABLE IF EXISTS feedback_questions;
    `);
  }
}
