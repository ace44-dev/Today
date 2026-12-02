import * as bcrypt from 'bcryptjs';
import type { MigrationInterface, QueryRunner } from 'typeorm';

const DEFAULT_PUBLISHER_EMAIL = 'nashriyot@gmail.com';
const LOCAL_PUBLISHER_PASSWORD = 'Nashriyot2026!';

export class CreatePublisherAccount1796600000000 implements MigrationInterface {
  name = 'CreatePublisherAccount1796600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role";
      ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "users_role_check";
      ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role"
        CHECK ("role" IN ('admin', 'student', 'teacher', 'publisher'));
    `);

    const email = (process.env.PUBLISHER_EMAIL || DEFAULT_PUBLISHER_EMAIL).trim().toLowerCase();
    const password = process.env.PUBLISHER_PASSWORD
      || (process.env.NODE_ENV === 'development' ? LOCAL_PUBLISHER_PASSWORD : '');

    // Only an explicit development environment gets the well-known default; every other
    // environment (production, staging, unset) must supply PUBLISHER_PASSWORD.
    if (!password) return;

    const passwordHash = await bcrypt.hash(password, 12);
    await queryRunner.query(
      `INSERT INTO "users" ("full_name", "email", "password_hash", "role")
       VALUES ($1, $2, $3, 'publisher')
       ON CONFLICT ("email") DO NOTHING`,
      ['Nashriyot operatori', email, passwordHash],
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const email = (process.env.PUBLISHER_EMAIL || DEFAULT_PUBLISHER_EMAIL).trim().toLowerCase();
    await queryRunner.query(
      `DELETE FROM "users" WHERE "email" = $1 AND "role" = 'publisher'`,
      [email],
    );
    await queryRunner.query(`
      ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role";
      ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role"
        CHECK ("role" IN ('admin', 'student', 'teacher'));
    `);
  }
}
