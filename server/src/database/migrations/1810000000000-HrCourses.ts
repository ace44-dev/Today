import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Yo'riqnoma onlayn kurs ko'rinishida.
 * - `hr_guides` endi kurs: ommaviy (xohlagan payt) yoki asosiy (yakuniy imtihoni bor; o'tish foizini HR qo'yadi).
 * - `hr_guide_lessons`: ketma-ket darslar (video, tavsif, PDF/rasm fayllar, dars testi).
 * - `hr_guide_progress`: xodim darsni ko'rgani va dars testi natijasi (mashq: qayta ishlanadi, jarima yo'q).
 * - `hr_guide_exams` + `hr_guide_exam_takers`: HR belgilagan kunda yakuniy imtihon, bir urinish; e'lon necha kun oldin.
 * - Jarima: `hr_pay_settings.course_exam_penalty` (superadmin), oylikda `course_fails` / `course_fine`, tarixda kind 'course'.
 * Eski yo'riqnomaning video, matn va PDF i kursning 1-darsiga ko'chiriladi (eski ustunlar o'chirilmaydi).
 */
export class HrCourses1810000000000 implements MigrationInterface {
  name = 'HrCourses1810000000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE hr_guides
        ADD COLUMN IF NOT EXISTS kind varchar(10) NOT NULL DEFAULT 'public' CHECK (kind IN ('public', 'main')),
        ADD COLUMN IF NOT EXISTS cover_url varchar(500),
        ADD COLUMN IF NOT EXISTS pass_percent int CHECK (pass_percent BETWEEN 1 AND 100),
        ADD COLUMN IF NOT EXISTS exam_questions jsonb NOT NULL DEFAULT '[]',
        ADD COLUMN IF NOT EXISTS exam_question_count int CHECK (exam_question_count BETWEEN 1 AND 200),
        ADD COLUMN IF NOT EXISTS exam_duration_min int CHECK (exam_duration_min BETWEEN 1 AND 240);

      CREATE TABLE IF NOT EXISTS hr_guide_lessons (
        id serial PRIMARY KEY,
        guide_id int NOT NULL REFERENCES hr_guides(id) ON DELETE CASCADE,
        sort int NOT NULL DEFAULT 0,
        title varchar(160) NOT NULL,
        description text,
        video_url varchar(500),
        files jsonb NOT NULL DEFAULT '[]',
        quiz jsonb NOT NULL DEFAULT '[]',
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS hr_guide_lessons_guide_idx ON hr_guide_lessons (guide_id, sort);

      CREATE TABLE IF NOT EXISTS hr_guide_progress (
        lesson_id int NOT NULL REFERENCES hr_guide_lessons(id) ON DELETE CASCADE,
        employee_id int NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        watched_at timestamptz,
        quiz_percent int,
        quiz_best int,
        quiz_attempts int NOT NULL DEFAULT 0,
        updated_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (lesson_id, employee_id)
      );

      CREATE TABLE IF NOT EXISTS hr_guide_exams (
        id serial PRIMARY KEY,
        guide_id int NOT NULL REFERENCES hr_guides(id) ON DELETE CASCADE,
        exam_date date NOT NULL,
        notify_days int NOT NULL DEFAULT 3 CHECK (notify_days BETWEEN 0 AND 30),
        note varchar(300),
        status varchar(10) NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'cancelled')),
        announced_at timestamptz,
        reminded_at timestamptz,
        closed_at timestamptz,
        created_by int REFERENCES users(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS hr_guide_exams_date_idx ON hr_guide_exams (exam_date, status);

      CREATE TABLE IF NOT EXISTS hr_guide_exam_takers (
        exam_id int NOT NULL REFERENCES hr_guide_exams(id) ON DELETE CASCADE,
        employee_id int NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        status varchar(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'started', 'done', 'missed')),
        items jsonb,
        answers jsonb,
        percent int,
        passed boolean,
        started_at timestamptz,
        finished_at timestamptz,
        PRIMARY KEY (exam_id, employee_id)
      );

      ALTER TABLE hr_pay_settings ADD COLUMN IF NOT EXISTS course_exam_penalty numeric(14,2);
      ALTER TABLE hr_payroll
        ADD COLUMN IF NOT EXISTS course_fails int NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS course_fine numeric(14,2) NOT NULL DEFAULT 0;
      ALTER TABLE hr_fines DROP CONSTRAINT IF EXISTS hr_fines_kind_check;
      ALTER TABLE hr_fines ADD CONSTRAINT hr_fines_kind_check CHECK (kind IN ('late', 'leave', 'exam', 'absent', 'course'));
    `);
    // Eski yo'riqnomalar: mazmuni kursning 1-darsi bo'ladi.
    await q.query(`
      INSERT INTO hr_guide_lessons (guide_id, sort, title, description, video_url, files)
      SELECT g.id, 0, g.title, NULLIF(concat_ws(E'\\n\\n', g.description, g.body), ''), g.video_url,
             CASE WHEN g.file_url IS NOT NULL THEN jsonb_build_array(jsonb_build_object('url', g.file_url, 'name', 'Hujjat (PDF)')) ELSE '[]'::jsonb END
        FROM hr_guides g
       WHERE NOT EXISTS (SELECT 1 FROM hr_guide_lessons l WHERE l.guide_id = g.id)
         AND (g.video_url IS NOT NULL OR g.file_url IS NOT NULL OR g.body IS NOT NULL)`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`
      DELETE FROM hr_fines WHERE kind = 'course';
      ALTER TABLE hr_fines DROP CONSTRAINT IF EXISTS hr_fines_kind_check;
      ALTER TABLE hr_fines ADD CONSTRAINT hr_fines_kind_check CHECK (kind IN ('late', 'leave', 'exam', 'absent'));
      ALTER TABLE hr_payroll DROP COLUMN IF EXISTS course_fine, DROP COLUMN IF EXISTS course_fails;
      ALTER TABLE hr_pay_settings DROP COLUMN IF EXISTS course_exam_penalty;
      DROP TABLE IF EXISTS hr_guide_exam_takers;
      DROP TABLE IF EXISTS hr_guide_exams;
      DROP TABLE IF EXISTS hr_guide_progress;
      DROP TABLE IF EXISTS hr_guide_lessons;
      ALTER TABLE hr_guides DROP COLUMN IF EXISTS exam_duration_min, DROP COLUMN IF EXISTS exam_question_count,
        DROP COLUMN IF EXISTS exam_questions, DROP COLUMN IF EXISTS pass_percent, DROP COLUMN IF EXISTS cover_url, DROP COLUMN IF EXISTS kind;
    `);
  }
}
