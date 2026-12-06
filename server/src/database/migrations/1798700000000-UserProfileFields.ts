import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Xodim akkauntiga rolga xos va xavfsizlik maydonlari:
 * lavozim, filial nomi (filial xodimi), fan (o'qituvchi), planshet raqami (planshet akkaunti),
 * oxirgi kirish, ketma-ket xato urinishlar, vaqtincha qulf va parol almashtirilgan vaqt.
 */
export class UserProfileFields1798700000000 implements MigrationInterface {
  name = 'UserProfileFields1798700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
        ADD COLUMN IF NOT EXISTS "position" varchar(120),
        ADD COLUMN IF NOT EXISTS "branch_name" varchar(120),
        ADD COLUMN IF NOT EXISTS "subject" varchar(100),
        ADD COLUMN IF NOT EXISTS "tablet_no" smallint CHECK ("tablet_no" IS NULL OR "tablet_no" BETWEEN 1 AND 5),
        ADD COLUMN IF NOT EXISTS "last_login_at" timestamptz,
        ADD COLUMN IF NOT EXISTS "failed_logins" integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "locked_until" timestamptz,
        ADD COLUMN IF NOT EXISTS "password_changed_at" timestamptz
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_users_tablet_no" ON "users" ("tablet_no") WHERE "tablet_no" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_users_tablet_no"`);
    await queryRunner.query(`
      ALTER TABLE "users"
        DROP COLUMN IF EXISTS "position", DROP COLUMN IF EXISTS "branch_name", DROP COLUMN IF EXISTS "subject",
        DROP COLUMN IF EXISTS "tablet_no", DROP COLUMN IF EXISTS "last_login_at", DROP COLUMN IF EXISTS "failed_logins",
        DROP COLUMN IF EXISTS "locked_until", DROP COLUMN IF EXISTS "password_changed_at"
    `);
  }
}
