import type { MigrationInterface, QueryRunner } from 'typeorm';

/** `admin` roli `superadmin` (CEO) ga o'zgartirildi; `manager` — bitta filial menejeri. */
export class RenameAdminToSuperadmin1799000000000 implements MigrationInterface {
  name = 'RenameAdminToSuperadmin1799000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role"`);
    await queryRunner.query(`UPDATE "users" SET "role" = 'superadmin' WHERE "role" = 'admin'`);
    await queryRunner.query(`
      ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role"
      CHECK ("role" IN ('superadmin', 'manager', 'examiner', 'teacher', 'publisher', 'student', 'author', 'warehouse', 'branch', 'tablet', 'yurist'))
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role"`);
    await queryRunner.query(`UPDATE "users" SET "role" = 'admin' WHERE "role" = 'superadmin'`);
    await queryRunner.query(`
      ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role"
      CHECK ("role" IN ('admin', 'manager', 'examiner', 'teacher', 'publisher', 'student', 'author', 'warehouse', 'branch', 'tablet', 'yurist'))
    `);
  }
}
