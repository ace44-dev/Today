import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Menejerning o'quvchilarni saqlab qolishi: oy yopilganda natija shu jadvalga muhrlanadi.
 * Shart (90%) bajarilmagan oyda menejerning KPI'si bekor bo'ladi; bajarilgan oyda superadmin KPI belgilaydi.
 */
export class ManagerRetention1808600000000 implements MigrationInterface {
  name = 'ManagerRetention1808600000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS retention_results (
        id serial PRIMARY KEY,
        period char(7) NOT NULL CHECK (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
        manager_user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        filial_id integer REFERENCES filials(id) ON DELETE SET NULL,
        total integer NOT NULL CHECK (total >= 0),
        left_count integer NOT NULL CHECK (left_count >= 0),
        unpaid_count integer NOT NULL CHECK (unpaid_count >= 0),
        retained_count integer NOT NULL CHECK (retained_count >= 0),
        percent numeric(5,1),
        passed boolean NOT NULL,
        closed boolean NOT NULL DEFAULT true,
        computed_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (period, manager_user_id)
      )`);
    await q.query(`CREATE INDEX IF NOT EXISTS "IDX_retention_manager" ON retention_results (manager_user_id, period DESC)`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS retention_results`);
  }
}
