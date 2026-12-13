import type { MigrationInterface, QueryRunner } from 'typeorm';

/** KPI endi ball emas, so'mdagi summa: oylikka qo'shiladi. Xodimning asosiy oyligi alohida saqlanadi. */
export class KpiMoney1800500000000 implements MigrationInterface {
  name = 'KpiMoney1800500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "kpi_role_settings" RENAME COLUMN "good_points" TO "good_amount";
      ALTER TABLE "kpi_role_settings" RENAME COLUMN "average_points" TO "average_amount";
      ALTER TABLE "kpi_role_settings" RENAME COLUMN "bad_points" TO "bad_amount";
      ALTER TABLE "kpi_role_settings"
        ALTER COLUMN "good_amount" SET DEFAULT 500000,
        ALTER COLUMN "average_amount" SET DEFAULT 250000,
        ALTER COLUMN "bad_amount" SET DEFAULT 0;
      UPDATE "kpi_role_settings" SET "good_amount" = 500000, "average_amount" = 250000, "bad_amount" = 0
        WHERE "good_amount" = 100 AND "average_amount" = 60 AND "bad_amount" = 20;

      ALTER TABLE "kpi_ratings" RENAME COLUMN "points" TO "amount";
      ALTER TABLE "kpi_ratings" ADD COLUMN IF NOT EXISTS "base_salary" integer NOT NULL DEFAULT 0 CHECK ("base_salary" >= 0);

      CREATE TABLE IF NOT EXISTS "kpi_salaries" (
        "user_id" integer PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
        "base_salary" integer NOT NULL DEFAULT 0 CHECK ("base_salary" >= 0),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS "kpi_salaries";
      ALTER TABLE "kpi_ratings" DROP COLUMN IF EXISTS "base_salary";
      ALTER TABLE "kpi_ratings" RENAME COLUMN "amount" TO "points";
      ALTER TABLE "kpi_role_settings" RENAME COLUMN "good_amount" TO "good_points";
      ALTER TABLE "kpi_role_settings" RENAME COLUMN "average_amount" TO "average_points";
      ALTER TABLE "kpi_role_settings" RENAME COLUMN "bad_amount" TO "bad_points";
    `);
  }
}
