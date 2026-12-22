import type { MigrationInterface, QueryRunner } from 'typeorm';

/** HR: ishga kirish arizalari. Ochiq sahifa (QR kod orqali) to'ldiriladi, HR "Arizalar" bo'limida ko'radi. */
export class HrApplications1806700000000 implements MigrationInterface {
  name = 'HrApplications1806700000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS hr_applications (
        id serial PRIMARY KEY,
        filial_id int NOT NULL REFERENCES filials(id),
        department_id int REFERENCES hr_departments(id) ON DELETE SET NULL,
        full_name varchar(160) NOT NULL,
        phone varchar(30) NOT NULL,
        birth_date date,
        education varchar(200),
        experience text,
        about text,
        status varchar(10) NOT NULL DEFAULT 'new' CHECK (status IN ('new','review','invited','rejected')),
        note varchar(500),
        employee_id int REFERENCES employees(id) ON DELETE SET NULL,
        reviewed_by int REFERENCES users(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`CREATE INDEX IF NOT EXISTS hr_applications_status_idx ON hr_applications (status, created_at DESC)`);
    await q.query(`CREATE INDEX IF NOT EXISTS hr_applications_phone_idx ON hr_applications (phone, created_at DESC)`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS hr_applications`);
  }
}
