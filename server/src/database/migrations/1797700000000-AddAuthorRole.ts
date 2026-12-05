import type { MigrationInterface, QueryRunner } from 'typeorm';

/** `author` — savol tuzuvchi (midle exam va boshqa imtihonlarni tuzadi/yuklaydi). */
export class AddAuthorRole1797700000000 implements MigrationInterface {
  name = 'AddAuthorRole1797700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role"`);
    await queryRunner.query(`
      ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role"
      CHECK ("role" IN ('admin', 'manager', 'examiner', 'teacher', 'publisher', 'student', 'author'))
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role"`);
    await queryRunner.query(`UPDATE "users" SET "role" = 'manager' WHERE "role" = 'author'`);
    await queryRunner.query(`
      ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role"
      CHECK ("role" IN ('admin', 'manager', 'examiner', 'teacher', 'publisher', 'student'))
    `);
  }
}
