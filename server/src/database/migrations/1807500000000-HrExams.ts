import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Xodimlar uchun fan/til imtihonlari: tayinlash, urinish (varaq qotirilgan holda) va Speaking yozuvlari. */
export class HrExams1807500000000 implements MigrationInterface {
  name = 'HrExams1807500000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS hr_exam_attempts (
        id serial PRIMARY KEY,
        employee_id int NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        paper_id int REFERENCES exam_papers(id) ON DELETE SET NULL,
        title varchar(200) NOT NULL,
        subject varchar(100) NOT NULL,
        snapshot jsonb NOT NULL,
        question_order jsonb NOT NULL DEFAULT '[]',
        status varchar(12) NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted')),
        started_at timestamptz NOT NULL DEFAULT now(),
        deadline_at timestamptz,
        submitted_at timestamptz,
        ended varchar(10),
        answers jsonb NOT NULL DEFAULT '{}',
        manual_scores jsonb NOT NULL DEFAULT '{}',
        score numeric(8,2),
        max_score numeric(8,2),
        section_scores jsonb NOT NULL DEFAULT '[]',
        needs_grading boolean NOT NULL DEFAULT false,
        graded_by int REFERENCES users(id) ON DELETE SET NULL
      );
      CREATE INDEX IF NOT EXISTS hr_exam_attempts_employee_idx ON hr_exam_attempts (employee_id, status);
      CREATE TABLE IF NOT EXISTS hr_exam_assignments (
        id serial PRIMARY KEY,
        employee_id int NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        paper_id int NOT NULL REFERENCES exam_papers(id) ON DELETE CASCADE,
        assigned_by int REFERENCES users(id) ON DELETE SET NULL,
        status varchar(12) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'started', 'done', 'cancelled')),
        attempt_id int REFERENCES hr_exam_attempts(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS hr_exam_assignments_open_uq ON hr_exam_assignments (employee_id, paper_id) WHERE status IN ('pending', 'started');
      CREATE TABLE IF NOT EXISTS hr_exam_recordings (
        attempt_id int NOT NULL REFERENCES hr_exam_attempts(id) ON DELETE CASCADE,
        question_id int NOT NULL,
        file_name varchar(120) NOT NULL,
        mime varchar(60) NOT NULL,
        bytes int NOT NULL,
        duration_sec int,
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (attempt_id, question_id)
      );
    `);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS hr_exam_recordings; DROP TABLE IF EXISTS hr_exam_assignments; DROP TABLE IF EXISTS hr_exam_attempts;`);
  }
}
