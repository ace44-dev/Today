import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * O'quvchini Telegram bilan bog'lash va bot bildirishnomalari.
 * - `telegram_user_id`: o'quvchi mini-appga kirganda imzosi tekshirilgan Telegram ID saqlanadi.
 * - `notify_enabled`: o'quvchi bildirishnomani o'chirib qo'ya oladi.
 * - `push_log`: bir xil eslatma ikki marta yuborilmasligi uchun belgi.
 */
export class StudentPush1799900000000 implements MigrationInterface {
  name = 'StudentPush1799900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "school_students"
        ADD COLUMN "telegram_user_id" bigint,
        ADD COLUMN "notify_enabled" boolean NOT NULL DEFAULT true
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_school_students_telegram" ON "school_students" ("telegram_user_id") WHERE "telegram_user_id" IS NOT NULL`,
    );
    await queryRunner.query(`
      CREATE TABLE "push_log" (
        "key" varchar(120) PRIMARY KEY,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "push_log"`);
    await queryRunner.query(`DROP INDEX "IDX_school_students_telegram"`);
    await queryRunner.query(`ALTER TABLE "school_students" DROP COLUMN "notify_enabled", DROP COLUMN "telegram_user_id"`);
  }
}
