import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Guruhga menejer va moliyachi biriktiriladi; NULL — filialdagi hamma menejer/moliyachiga ochiq (eskicha). */
export class GroupOwners1807900000000 implements MigrationInterface {
  name = 'GroupOwners1807900000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE groups
        ADD COLUMN IF NOT EXISTS manager_user_id integer REFERENCES users(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS accountant_user_id integer REFERENCES users(id) ON DELETE SET NULL;
      CREATE INDEX IF NOT EXISTS groups_manager_idx ON groups (manager_user_id);
      CREATE INDEX IF NOT EXISTS groups_accountant_idx ON groups (accountant_user_id);
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS groups_manager_idx;
      DROP INDEX IF EXISTS groups_accountant_idx;
      ALTER TABLE groups DROP COLUMN IF EXISTS manager_user_id, DROP COLUMN IF EXISTS accountant_user_id;
    `);
  }
}
