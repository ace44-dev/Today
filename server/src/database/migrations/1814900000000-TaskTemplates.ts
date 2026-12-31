import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Tayyor vazifalar (shablonlar): oldindan kiritiladi, kerak payti bir bosishda xodimga beriladi. */
export class TaskTemplates1814900000000 implements MigrationInterface {
  name = 'TaskTemplates1814900000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS task_templates (
        id serial PRIMARY KEY,
        title varchar(200) NOT NULL,
        description text NOT NULL DEFAULT '',
        images jsonb NOT NULL DEFAULT '[]'::jsonb,
        steps jsonb NOT NULL DEFAULT '[]'::jsonb,
        due_days integer CHECK (due_days IS NULL OR due_days BETWEEN 0 AND 365),
        kpi_amount integer NOT NULL DEFAULT 0 CHECK (kpi_amount >= 0),
        created_by integer REFERENCES users(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS task_templates`);
  }
}
