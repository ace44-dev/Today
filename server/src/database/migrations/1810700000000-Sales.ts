import type { MigrationInterface, QueryRunner } from 'typeorm';

const ROLES = [
  'superadmin', 'manager', 'examiner', 'teacher', 'publisher', 'student', 'author', 'warehouse', 'branch', 'tablet',
  'yurist', 'accountant', 'support_teacher', 'hr', 'head_manager', 'chief_accountant', 'head_teacher',
];
const list = (roles: string[]) => roles.map((role) => `'${role}'`).join(', ');

/**
 * Sotuv (marketing) bo'limi: `sales` roli, saytdan va reklama havolalaridan kelgan leadlar, qo'ng'iroq jurnali.
 * Menejer o'quvchini ro'yxatdan o'tkazganda lead tug'ilgan sana (+ telefon yoki ism) bo'yicha topiladi va sotuvchiga KPI yoziladi.
 */
export class Sales1810700000000 implements MigrationInterface {
  name = 'Sales1810700000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role"`);
    await q.query(`ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role" CHECK ("role" IN (${list([...ROLES, 'sales'])}))`);
    await q.query(`
      CREATE TABLE IF NOT EXISTS sales_campaigns (
        id serial PRIMARY KEY,
        name varchar(120) NOT NULL,
        slug varchar(40) NOT NULL UNIQUE,
        channel varchar(20) NOT NULL DEFAULT 'instagram' CHECK (channel IN ('instagram', 'telegram', 'facebook', 'youtube', 'other')),
        course varchar(150),
        is_active boolean NOT NULL DEFAULT true,
        created_by integer REFERENCES users(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await q.query(`
      CREATE TABLE IF NOT EXISTS sales_leads (
        id serial PRIMARY KEY,
        source varchar(20) NOT NULL DEFAULT 'site' CHECK (source IN ('site', 'campaign', 'manual')),
        campaign_id integer REFERENCES sales_campaigns(id) ON DELETE SET NULL,
        family_id integer,
        first_name varchar(80) NOT NULL,
        last_name varchar(80) NOT NULL DEFAULT '',
        birth_date date,
        phone varchar(30) NOT NULL,
        phone_digits varchar(20) NOT NULL,
        parent_name varchar(120),
        course varchar(150),
        note text,
        status varchar(20) NOT NULL DEFAULT 'new'
          CHECK (status IN ('new', 'no_answer', 'callback', 'interested', 'visit_planned', 'enrolled', 'rejected')),
        callback_at timestamptz,
        assignee_id integer REFERENCES users(id) ON DELETE SET NULL,
        student_id uuid,
        matched_at timestamptz,
        matched_by integer REFERENCES users(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await q.query(`CREATE INDEX IF NOT EXISTS sales_leads_birth_idx ON sales_leads (birth_date)`);
    await q.query(`CREATE INDEX IF NOT EXISTS sales_leads_phone_idx ON sales_leads (phone_digits)`);
    await q.query(`CREATE INDEX IF NOT EXISTS sales_leads_status_idx ON sales_leads (status, updated_at DESC)`);
    await q.query(`
      CREATE TABLE IF NOT EXISTS sales_calls (
        id serial PRIMARY KEY,
        lead_id integer NOT NULL REFERENCES sales_leads(id) ON DELETE CASCADE,
        user_id integer REFERENCES users(id) ON DELETE SET NULL,
        result varchar(20) NOT NULL CHECK (result IN ('no_answer', 'callback', 'interested', 'visit_planned', 'rejected', 'note')),
        note text,
        callback_at timestamptz,
        at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await q.query(`CREATE INDEX IF NOT EXISTS sales_calls_lead_idx ON sales_calls (lead_id, at)`);
    await q.query(`
      INSERT INTO kpi_rules (key, role, label, hint, kind, amount, active, sort)
      VALUES ('sales_enrolled', 'sales', 'Sotuv: lead o‘quvchi bo‘lib keldi',
              'Sotuvchi gaplashgan lead markazga kelib ro‘yxatdan o‘tganda (tug‘ilgan sana bo‘yicha topiladi)', 'auto', 0, false, 900)
      ON CONFLICT (key) DO NOTHING
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DELETE FROM kpi_rules WHERE key = 'sales_enrolled'`);
    await q.query(`DROP TABLE IF EXISTS sales_calls`);
    await q.query(`DROP TABLE IF EXISTS sales_leads`);
    await q.query(`DROP TABLE IF EXISTS sales_campaigns`);
    await q.query(`DELETE FROM "users" WHERE "role" = 'sales'`);
    await q.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role"`);
    await q.query(`ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role" CHECK ("role" IN (${list(ROLES)}))`);
  }
}
