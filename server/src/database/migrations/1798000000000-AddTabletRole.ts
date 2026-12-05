import type { MigrationInterface, QueryRunner } from 'typeorm';

/** `tablet` — imtihon plansheti akkaunti: faqat o'z planshet paneliga (/tablet) kiradi. */
export class AddTabletRole1798000000000 implements MigrationInterface {
  name = 'AddTabletRole1798000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role"`);
    await queryRunner.query(`
      ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role"
      CHECK ("role" IN ('admin', 'manager', 'examiner', 'teacher', 'publisher', 'student', 'author', 'warehouse', 'branch', 'tablet'))
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role"`);
    await queryRunner.query(`DELETE FROM "users" WHERE "role" = 'tablet'`);
    await queryRunner.query(`
      ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role"
      CHECK ("role" IN ('admin', 'manager', 'examiner', 'teacher', 'publisher', 'student', 'author', 'warehouse', 'branch'))
    `);
  }
}
