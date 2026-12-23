import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Mavzu bo'yicha uy vazifasi testlari: har mavzuga 3 daraja (examiner kiritadi, o'tish foizini o'zi qo'yadi).
 * O'quvchi uyda ishlaydi. 1–2-darajada past natija: o'qituvchi aybdor, o'quvchi mavzuni qayta o'tish uchun supportga.
 * 3-darajada past natija: o'quvchi aybdor, unga ogohlantirish.
 */
export class TopicTests1809800000000 implements MigrationInterface {
  name = 'TopicTests1809800000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS topic_tests (
        id serial PRIMARY KEY,
        unit_id int NOT NULL REFERENCES course_plan_units(id) ON DELETE CASCADE,
        level smallint NOT NULL CHECK (level BETWEEN 1 AND 3),
        pass_percent smallint NOT NULL DEFAULT 60 CHECK (pass_percent BETWEEN 1 AND 100),
        questions jsonb NOT NULL DEFAULT '[]'::jsonb,
        is_published boolean NOT NULL DEFAULT false,
        created_by int REFERENCES users(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (unit_id, level)
      )`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS topic_test_attempts (
        id serial PRIMARY KEY,
        test_id int NOT NULL REFERENCES topic_tests(id) ON DELETE CASCADE,
        student_id int NOT NULL REFERENCES school_students(id) ON DELETE CASCADE,
        group_id int REFERENCES school_groups(id) ON DELETE SET NULL,
        answers jsonb NOT NULL DEFAULT '[]'::jsonb,
        correct int NOT NULL DEFAULT 0,
        total int NOT NULL DEFAULT 0,
        percent numeric(5,2) NOT NULL DEFAULT 0,
        passed boolean NOT NULL DEFAULT false,
        fault text CHECK (fault IN ('teacher', 'student')),
        makeup_id int REFERENCES makeup_lessons(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (test_id, student_id)
      )`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS topic_test_attempts_student_idx ON topic_test_attempts (student_id)`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS topic_test_attempts`);
    await queryRunner.query(`DROP TABLE IF EXISTS topic_tests`);
  }
}
