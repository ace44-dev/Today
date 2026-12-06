import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Planshetlar uchun bitta umumiy akkaunt: planshet raqami endi kirgandan keyin tanlanadi, akkauntga bog'lanmaydi. */
export class DropUserTabletNo1798800000000 implements MigrationInterface {
  name = 'DropUserTabletNo1798800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_users_tablet_no"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "tablet_no"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "tablet_no" smallint CHECK ("tablet_no" IS NULL OR "tablet_no" BETWEEN 1 AND 5)`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_users_tablet_no" ON "users" ("tablet_no") WHERE "tablet_no" IS NOT NULL`,
    );
  }
}
