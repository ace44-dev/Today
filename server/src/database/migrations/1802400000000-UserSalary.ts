import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Xodimning oylik maoshi (so'm): faqat superadmin belgilaydi va ko'radi. */
export class UserSalary1802400000000 implements MigrationInterface {
  name = 'UserSalary1802400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS monthly_salary numeric(12,2)`);
    await queryRunner.query(`ALTER TABLE users ADD CONSTRAINT "CHK_users_monthly_salary" CHECK (monthly_salary IS NULL OR monthly_salary >= 0)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE users DROP CONSTRAINT IF EXISTS "CHK_users_monthly_salary"`);
    await queryRunner.query(`ALTER TABLE users DROP COLUMN IF EXISTS monthly_salary`);
  }
}
