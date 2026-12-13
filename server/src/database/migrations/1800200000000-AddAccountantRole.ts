import type { MigrationInterface, QueryRunner } from 'typeorm';

/** `accountant` — buxgalter: to'lovlar, qarzdorlar, xarajatlar va moliyaviy xulosa bilan ishlaydi. */
export class AddAccountantRole1800200000000 implements MigrationInterface {
  name = 'AddAccountantRole1800200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role"`);
    await queryRunner.query(`
      ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role"
      CHECK ("role" IN ('superadmin', 'manager', 'examiner', 'teacher', 'publisher', 'student', 'author', 'warehouse', 'branch', 'tablet', 'yurist', 'accountant'))
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role"`);
    await queryRunner.query(`DELETE FROM "users" WHERE "role" = 'accountant'`);
    await queryRunner.query(`
      ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role"
      CHECK ("role" IN ('superadmin', 'manager', 'examiner', 'teacher', 'publisher', 'student', 'author', 'warehouse', 'branch', 'tablet', 'yurist'))
    `);
  }
}
