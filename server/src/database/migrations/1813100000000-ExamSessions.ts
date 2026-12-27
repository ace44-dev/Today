import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Xodimlar imtihoni seansi: aniq kun va soat oralig'i, online yoki offline (filial va xona).
 * Vaqtida topshirilmagan tayinlash "missed" bo'ladi va past natija kabi jarimaga qo'shiladi.
 */
export class ExamSessions1813100000000 implements MigrationInterface {
  name = 'ExamSessions1813100000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS hr_exam_sessions (
        id serial PRIMARY KEY,
        subject varchar(100) NOT NULL,
        starts_at timestamptz NOT NULL,
        ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
        mode varchar(10) NOT NULL DEFAULT 'online' CHECK (mode IN ('online', 'offline')),
        filial_id integer REFERENCES filials(id) ON DELETE SET NULL,
        room varchar(40),
        created_by integer REFERENCES users(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`ALTER TABLE hr_exam_assignments ADD COLUMN IF NOT EXISTS session_id integer REFERENCES hr_exam_sessions(id) ON DELETE SET NULL`);
    await q.query(`ALTER TABLE hr_exam_assignments DROP CONSTRAINT IF EXISTS hr_exam_assignments_status_check`);
    await q.query(`ALTER TABLE hr_exam_assignments ADD CONSTRAINT hr_exam_assignments_status_check
      CHECK (status IN ('pending', 'started', 'done', 'cancelled', 'missed'))`);
    await q.query(`CREATE INDEX IF NOT EXISTS hr_exam_assignments_session_idx ON hr_exam_assignments (session_id) WHERE session_id IS NOT NULL`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`UPDATE hr_exam_assignments SET status = 'cancelled' WHERE status = 'missed'`);
    await q.query(`ALTER TABLE hr_exam_assignments DROP CONSTRAINT IF EXISTS hr_exam_assignments_status_check`);
    await q.query(`ALTER TABLE hr_exam_assignments ADD CONSTRAINT hr_exam_assignments_status_check
      CHECK (status IN ('pending', 'started', 'done', 'cancelled'))`);
    await q.query(`ALTER TABLE hr_exam_assignments DROP COLUMN IF EXISTS session_id`);
    await q.query(`DROP TABLE IF EXISTS hr_exam_sessions`);
  }
}
