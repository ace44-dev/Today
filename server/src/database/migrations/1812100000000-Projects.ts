import type { MigrationInterface, QueryRunner } from 'typeorm';

const ROLES = [
  'superadmin', 'manager', 'examiner', 'teacher', 'publisher', 'student', 'author', 'warehouse', 'branch', 'tablet',
  'yurist', 'accountant', 'support_teacher', 'hr', 'head_manager', 'chief_accountant', 'head_teacher', 'sales',
];
const list = (roles: string[]) => roles.map((role) => `'${role}'`).join(', ');

/**
 * Davlat loyihalari (2+6, UzEdu, Vaucher): `project_manager` roli va oddiy kurslardan butunlay alohida hisob.
 * Loyiha o'quvchisi `group_members` ga yozilmaydi, shuning uchun oddiy kassa, qarzdorlik va rejaga kirmaydi.
 */
export class Projects1812100000000 implements MigrationInterface {
  name = 'Projects1812100000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role"`);
    await q.query(`ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role" CHECK ("role" IN (${list([...ROLES, 'project_manager'])}))`);
    await q.query(`
      CREATE TABLE IF NOT EXISTS projects (
        id serial PRIMARY KEY,
        name varchar(80) NOT NULL UNIQUE,
        kind varchar(20) NOT NULL DEFAULT 'other' CHECK (kind IN ('2+6', 'uzedu', 'voucher', 'other')),
        self_months integer NOT NULL DEFAULT 0 CHECK (self_months BETWEEN 0 AND 12),
        state_months integer NOT NULL DEFAULT 6 CHECK (state_months BETWEEN 1 AND 24),
        state_monthly_default numeric(12,2) NOT NULL DEFAULT 0 CHECK (state_monthly_default >= 0),
        deduction_pct numeric(5,2) NOT NULL DEFAULT 10.5 CHECK (deduction_pct BETWEEN 0 AND 50),
        teacher_pct numeric(5,2) NOT NULL DEFAULT 30 CHECK (teacher_pct BETWEEN 0 AND 90),
        min_attendance_pct numeric(5,2) NOT NULL DEFAULT 70 CHECK (min_attendance_pct BETWEEN 0 AND 100),
        is_active boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`
      CREATE TABLE IF NOT EXISTS project_students (
        id serial PRIMARY KEY,
        project_id integer NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
        filial_id integer NOT NULL REFERENCES filials(id) ON DELETE RESTRICT,
        full_name varchar(160) NOT NULL,
        phone varchar(30),
        birth_date date,
        subject varchar(80),
        teacher_user_id integer REFERENCES users(id) ON DELETE SET NULL,
        start_date date NOT NULL,
        course_price numeric(12,2) NOT NULL CHECK (course_price > 0),
        state_monthly numeric(12,2) NOT NULL CHECK (state_monthly >= 0),
        status varchar(12) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'finished', 'left')),
        left_at date,
        left_note varchar(300),
        note varchar(300),
        created_by integer REFERENCES users(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`CREATE INDEX IF NOT EXISTS project_students_filial_idx ON project_students (filial_id, status)`);
    await q.query(`CREATE INDEX IF NOT EXISTS project_students_teacher_idx ON project_students (teacher_user_id)`);
    await q.query(`
      CREATE TABLE IF NOT EXISTS project_attendance (
        id serial PRIMARY KEY,
        project_student_id integer NOT NULL REFERENCES project_students(id) ON DELETE CASCADE,
        day date NOT NULL,
        present boolean NOT NULL,
        marked_by integer REFERENCES users(id) ON DELETE SET NULL,
        marked_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (project_student_id, day)
      )`);
    await q.query(`
      CREATE TABLE IF NOT EXISTS project_payments (
        id serial PRIMARY KEY,
        project_student_id integer NOT NULL REFERENCES project_students(id) ON DELETE RESTRICT,
        period_no integer CHECK (period_no IS NULL OR period_no >= 1),
        kind varchar(8) NOT NULL CHECK (kind IN ('self', 'diff', 'state')),
        method varchar(8) NOT NULL CHECK (method IN ('bank', 'cash')),
        amount numeric(12,2) NOT NULL CHECK (amount > 0),
        deduction_pct numeric(5,2) NOT NULL,
        paid_on date NOT NULL,
        note varchar(300),
        created_by integer REFERENCES users(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        voided_at timestamptz,
        voided_by integer REFERENCES users(id) ON DELETE SET NULL,
        void_reason varchar(300),
        CHECK ((kind = 'self') = (period_no IS NULL))
      )`);
    await q.query(`CREATE INDEX IF NOT EXISTS project_payments_student_idx ON project_payments (project_student_id) WHERE voided_at IS NULL`);
    await q.query(`
      CREATE TABLE IF NOT EXISTS project_teacher_payouts (
        id serial PRIMARY KEY,
        teacher_user_id integer NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        period varchar(7) NOT NULL,
        amount numeric(12,2) NOT NULL CHECK (amount > 0),
        paid_by integer REFERENCES users(id) ON DELETE SET NULL,
        paid_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`CREATE INDEX IF NOT EXISTS project_teacher_payouts_idx ON project_teacher_payouts (teacher_user_id, period)`);
    await q.query(`
      INSERT INTO projects (name, kind, self_months, state_months, state_monthly_default) VALUES
        ('2+6', '2+6', 2, 6, 412000), ('UzEdu', 'uzedu', 0, 6, 412000), ('Vaucher', 'voucher', 0, 3, 0)
      ON CONFLICT (name) DO NOTHING`);
    await q.query(`INSERT INTO departure_reasons (key, label, sort) VALUES ('to_project', 'Loyihaga ötdi (2+6, UzEdu)', 65) ON CONFLICT (key) DO NOTHING`);
    await q.query(`
      INSERT INTO kpi_rules (key, role, label, hint, kind, amount, active, sort)
      VALUES ('project_enrolled', 'project_manager', 'Loyiha: yangi öquvçi röyxatga olindi',
              'Loyihalar menejeri loyiha öquvçisini röyxatga olganda (bir öquvçi uçun bir marta)', 'auto', 0, false, 950)
      ON CONFLICT (key) DO NOTHING`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DELETE FROM kpi_rules WHERE key = 'project_enrolled'`);
    await q.query(`DELETE FROM departure_reasons WHERE key = 'to_project'`);
    await q.query(`DROP TABLE IF EXISTS project_teacher_payouts`);
    await q.query(`DROP TABLE IF EXISTS project_payments`);
    await q.query(`DROP TABLE IF EXISTS project_attendance`);
    await q.query(`DROP TABLE IF EXISTS project_students`);
    await q.query(`DROP TABLE IF EXISTS projects`);
    await q.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role"`);
    await q.query(`ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role" CHECK ("role" IN (${list(ROLES)}))`);
  }
}
