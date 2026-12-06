import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Fayl/rasm biriktirish: xodim rasmi, kurs rasmi, to'lov/xarajat cheki, dars materiali, uy vazifasi fayli, sayt galereyasi. */
export class MoreUploads1799200000000 implements MigrationInterface {
  name = 'MoreUploads1799200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "avatar_url" text`);
    await queryRunner.query(`ALTER TABLE "courses" ADD COLUMN IF NOT EXISTS "image_url" text`);
    await queryRunner.query(`ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "receipt_url" text`);
    await queryRunner.query(`ALTER TABLE "expenses" ADD COLUMN IF NOT EXISTS "receipt_url" text`);
    await queryRunner.query(`
      ALTER TABLE "lesson_plans"
        ADD COLUMN IF NOT EXISTS "material_url" text,
        ADD COLUMN IF NOT EXISTS "material_name" varchar(200) NOT NULL DEFAULT ''
    `);
    await queryRunner.query(`ALTER TABLE "homework_submissions" ADD COLUMN IF NOT EXISTS "file_url" text`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "site_gallery" (
        "id" SERIAL PRIMARY KEY,
        "image_url" text NOT NULL,
        "caption" varchar(160) NOT NULL DEFAULT '',
        "sort_order" int NOT NULL DEFAULT 0,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "site_gallery"`);
    await queryRunner.query(`ALTER TABLE "homework_submissions" DROP COLUMN IF EXISTS "file_url"`);
    await queryRunner.query(`ALTER TABLE "lesson_plans" DROP COLUMN IF EXISTS "material_name", DROP COLUMN IF EXISTS "material_url"`);
    await queryRunner.query(`ALTER TABLE "expenses" DROP COLUMN IF EXISTS "receipt_url"`);
    await queryRunner.query(`ALTER TABLE "payments" DROP COLUMN IF EXISTS "receipt_url"`);
    await queryRunner.query(`ALTER TABLE "courses" DROP COLUMN IF EXISTS "image_url"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "avatar_url"`);
  }
}
