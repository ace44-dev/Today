import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Yo'riqnoma bo'yicha imtihon (ishlab turgan xodimlar uchun): HR mavzularni (yo'riqnoma darslari) va har biridan
 * savol sonini tanlaydi, vaqt va joyni belgilaydi. Savollar darslarning testlaridan tasodifiy olinadi, natija `hr_tests`
 * da (kind 'guide'). O'tolmagan yoki kirmagan xodimga `course_exam_penalty` jarimasi yoziladi.
 */
export class HrGuideExams1814500000000 implements MigrationInterface {
  name = 'HrGuideExams1814500000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS hr_guide_exams (
        id serial PRIMARY KEY,
        title varchar(200) NOT NULL,
        plan jsonb NOT NULL,
        pass_percent integer NOT NULL CHECK (pass_percent BETWEEN 1 AND 100),
        duration_min integer CHECK (duration_min IS NULL OR duration_min BETWEEN 1 AND 600),
        starts_at timestamptz NOT NULL,
        ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
        mode varchar(10) NOT NULL CHECK (mode IN ('online', 'offline')),
        filial_id integer REFERENCES filials(id) ON DELETE SET NULL,
        room varchar(60),
        created_by integer REFERENCES users(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        cancelled_at timestamptz
      );
      CREATE TABLE IF NOT EXISTS hr_guide_exam_assignments (
        id serial PRIMARY KEY,
        exam_id integer NOT NULL REFERENCES hr_guide_exams(id) ON DELETE CASCADE,
        employee_id integer NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        status varchar(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'started', 'done', 'missed', 'cancelled')),
        test_id integer REFERENCES hr_tests(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (exam_id, employee_id)
      );
      CREATE INDEX IF NOT EXISTS hr_guide_exam_assignments_employee_idx ON hr_guide_exam_assignments (employee_id, status);
      ALTER TABLE hr_tests DROP CONSTRAINT IF EXISTS hr_tests_kind_check;
      ALTER TABLE hr_tests ADD CONSTRAINT hr_tests_kind_check CHECK (kind IN ('probation', 'periodic', 'assigned', 'guide'));
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`
      DROP TABLE IF EXISTS hr_guide_exam_assignments;
      DROP TABLE IF EXISTS hr_guide_exams;
      DELETE FROM hr_tests WHERE kind = 'guide';
      ALTER TABLE hr_tests DROP CONSTRAINT IF EXISTS hr_tests_kind_check;
      ALTER TABLE hr_tests ADD CONSTRAINT hr_tests_kind_check CHECK (kind IN ('probation', 'periodic', 'assigned'));
    `);
  }
}
