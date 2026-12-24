import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Xodimlar murojaatlari: har xodim o'z muammosi bo'yicha bo'limga yozadi, superadmin (yoki bo'lim) mas'ulga yo'naltiradi.
 * KPI qaytarish daftari: keyingi bosqichdagi xodim (yoki superadmin) ma'lumot noto'g'ri deb topsa, berilgan KPI qaytariladi.
 */
export class StaffTickets1810600000000 implements MigrationInterface {
  name = 'StaffTickets1810600000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS staff_tickets (
        id serial PRIMARY KEY,
        author_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        filial_id integer REFERENCES filials(id) ON DELETE SET NULL,
        department varchar(20) NOT NULL CHECK (department IN ('superadmin', 'hr', 'finance', 'manager', 'academic', 'legal')),
        subject varchar(200) NOT NULL,
        status varchar(20) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'resolved', 'rejected')),
        assignee_id integer REFERENCES users(id) ON DELETE SET NULL,
        assigned_by integer REFERENCES users(id) ON DELETE SET NULL,
        assigned_at timestamptz,
        resolution text,
        resolved_by integer REFERENCES users(id) ON DELETE SET NULL,
        resolved_at timestamptz,
        author_seen_at timestamptz,
        staff_seen_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS staff_tickets_author_idx ON staff_tickets (author_id, updated_at DESC)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS staff_tickets_dept_idx ON staff_tickets (department, status)`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS staff_ticket_posts (
        id serial PRIMARY KEY,
        ticket_id integer NOT NULL REFERENCES staff_tickets(id) ON DELETE CASCADE,
        author_id integer REFERENCES users(id) ON DELETE SET NULL,
        text text NOT NULL,
        system boolean NOT NULL DEFAULT false,
        at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS staff_ticket_posts_ticket_idx ON staff_ticket_posts (ticket_id, at)`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS kpi_reversals (
        id serial PRIMARY KEY,
        entry_id integer NOT NULL,
        user_id integer REFERENCES users(id) ON DELETE SET NULL,
        rule_key varchar(60) NOT NULL,
        amount integer NOT NULL,
        period char(7) NOT NULL,
        ref_type varchar(40),
        ref_id varchar(80),
        label text,
        filial_id integer,
        reason text NOT NULL,
        reversed_by integer REFERENCES users(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS kpi_reversals`);
    await queryRunner.query(`DROP TABLE IF EXISTS staff_ticket_posts`);
    await queryRunner.query(`DROP TABLE IF EXISTS staff_tickets`);
  }
}
