import type { MigrationInterface, QueryRunner } from 'typeorm';

/** `tablet` roli qaytarildi (1798400000000 olib tashlagan edi). Rollar ro'yxati CHECK'da qayta yoziladi. */
export class RestoreTabletRole1798600000000 implements MigrationInterface {
  name = 'RestoreTabletRole1798600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role"`);
    await queryRunner.query(`
      ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role"
      CHECK ("role" IN ('admin', 'manager', 'examiner', 'teacher', 'publisher', 'student', 'author', 'warehouse', 'branch', 'tablet', 'yurist'))
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role"`);
    await queryRunner.query(`DELETE FROM "users" WHERE "role" = 'tablet'`);
    await queryRunner.query(`
      ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role"
      CHECK ("role" IN ('admin', 'manager', 'examiner', 'teacher', 'publisher', 'student', 'author', 'warehouse', 'branch', 'yurist'))
    `);
  }
}
