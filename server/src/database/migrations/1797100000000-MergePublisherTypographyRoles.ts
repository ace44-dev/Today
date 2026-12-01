import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `typography` va `publisher` bitta amaldagi shaxs (nashriyot/tipografiya) edi.
 * Yagona `publisher` roli qoldiriladi; mavjud `typography` hisoblar unga o'tadi.
 */
export class MergePublisherTypographyRoles1797100000000 implements MigrationInterface {
  name = 'MergePublisherTypographyRoles1797100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role"`);
    await queryRunner.query(`UPDATE "users" SET "role" = 'publisher' WHERE "role" = 'typography'`);
    await queryRunner.query(`
      ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role"
      CHECK ("role" IN ('admin', 'manager', 'examiner', 'teacher', 'publisher', 'student'))
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Qaysi hisoblar avval `typography` bo'lganini qayta tiklab bo'lmaydi;
    // ular `publisher` bo'lib qoladi, faqat cheklov eski ro'yxatga qaytariladi.
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role"`);
    await queryRunner.query(`
      ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role"
      CHECK ("role" IN ('admin', 'manager', 'examiner', 'typography', 'teacher', 'publisher', 'student'))
    `);
  }
}
