import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `warehouse` — ombor mudiri, `branch` — filialdagi kitob buyurtmachisi.
 * Kitob oqimi: filial → ombor → tipografiya → ombor → filial.
 */
export class AddWarehouseBranchRoles1797900000000 implements MigrationInterface {
  name = 'AddWarehouseBranchRoles1797900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role"`);
    await queryRunner.query(`
      ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role"
      CHECK ("role" IN ('admin', 'manager', 'examiner', 'teacher', 'publisher', 'student', 'author', 'warehouse', 'branch'))
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role"`);
    await queryRunner.query(`UPDATE "users" SET "role" = 'manager' WHERE "role" IN ('warehouse', 'branch')`);
    await queryRunner.query(`
      ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role"
      CHECK ("role" IN ('admin', 'manager', 'examiner', 'teacher', 'publisher', 'student', 'author'))
    `);
  }
}
