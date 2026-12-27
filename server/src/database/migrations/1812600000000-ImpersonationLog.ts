import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Yoshulli qaysi xodim paneliga qachon kirgani. */
export class ImpersonationLog1812600000000 implements MigrationInterface {
  name = 'ImpersonationLog1812600000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS impersonation_log (
        id serial PRIMARY KEY,
        superadmin_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS impersonation_log`);
  }
}
