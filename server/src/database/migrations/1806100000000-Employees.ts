import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * HR: xodimlar kartasi. `employees` — xodimning kadrlar yozuvi; tizim foydalanuvchisi (`users`)ga
 * ixtiyoriy bog'lanadi (qo'riqchi kabi tizimga kirmaydigan xodim ham yoziladi).
 * Bo'lim va lavozim alohida jadvallarda: lavozim bo'limga tegishli.
 */
export class Employees1806100000000 implements MigrationInterface {
  name = 'Employees1806100000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS hr_departments (
        id serial PRIMARY KEY,
        name varchar(120) NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`CREATE UNIQUE INDEX IF NOT EXISTS hr_departments_name_uq ON hr_departments (lower(name))`);
    await q.query(`
      CREATE TABLE IF NOT EXISTS hr_positions (
        id serial PRIMARY KEY,
        department_id int NOT NULL REFERENCES hr_departments(id) ON DELETE CASCADE,
        name varchar(120) NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`CREATE UNIQUE INDEX IF NOT EXISTS hr_positions_name_uq ON hr_positions (department_id, lower(name))`);
    await q.query(`
      CREATE TABLE IF NOT EXISTS employees (
        id serial PRIMARY KEY,
        user_id int UNIQUE REFERENCES users(id) ON DELETE SET NULL,
        filial_id int REFERENCES filials(id),
        last_name varchar(80) NOT NULL,
        first_name varchar(80) NOT NULL,
        middle_name varchar(80),
        birth_date date,
        gender varchar(10),
        passport_series varchar(20),
        pinfl varchar(14),
        phone varchar(30),
        email varchar(255),
        department_id int REFERENCES hr_departments(id) ON DELETE SET NULL,
        position_id int REFERENCES hr_positions(id) ON DELETE SET NULL,
        hire_date date,
        status varchar(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','probation','leave','dismissed')),
        pay_type varchar(10) NOT NULL DEFAULT 'monthly' CHECK (pay_type IN ('monthly','daily','hourly')),
        pay_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (pay_amount >= 0),
        address text,
        emergency_name varchar(120),
        emergency_phone varchar(30),
        education varchar(200),
        notes text,
        dismissed_at date,
        dismissed_reason varchar(200),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`CREATE INDEX IF NOT EXISTS employees_filial_idx ON employees (filial_id)`);
    await q.query(`CREATE INDEX IF NOT EXISTS employees_status_idx ON employees (status)`);
    await q.query(`CREATE UNIQUE INDEX IF NOT EXISTS employees_pinfl_uq ON employees (pinfl) WHERE pinfl IS NOT NULL`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS employees`);
    await q.query(`DROP TABLE IF EXISTS hr_positions`);
    await q.query(`DROP TABLE IF EXISTS hr_departments`);
  }
}
