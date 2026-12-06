import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Asosiy sayt o'qituvchilari (rasmi bilan) bazaga: superadmin tahrirlaydi.
 * Kitobga PDF fayl biriktirish uchun `books.file_url`.
 */
export class SiteContentUploads1799100000000 implements MigrationInterface {
  name = 'SiteContentUploads1799100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "site_teachers" (
        "id" SERIAL PRIMARY KEY,
        "name" varchar(120) NOT NULL,
        "subject" varchar(160) NOT NULL DEFAULT '',
        "experience" varchar(40) NOT NULL DEFAULT '',
        "tag" varchar(120) NOT NULL DEFAULT '',
        "image_url" text,
        "sort_order" int NOT NULL DEFAULT 0,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      INSERT INTO "site_teachers" ("name", "subject", "experience", "tag", "image_url", "sort_order")
      SELECT * FROM (VALUES
        ('Aziza Karimova', 'Ingliz tili · IELTS / CEFR', '8 yil', 'IELTS 8.5', '/teachers/aziza.png', 1),
        ('Sardor Matyoqubov', 'Matematika', '6 yil', 'Prezident maktabi tayyorlovi', '/teachers/sardor.png', 2),
        ('Madina Yusupova', 'Kimyo va Biologiya', '7 yil', 'Milliy sertifikat', '/teachers/madina.png', 3),
        ('Bekzod Ollaberganov', 'Rus tili', '5 yil', 'C1 daraja', '/teachers/bekzod.png', 4)
      ) AS seed(name, subject, experience, tag, image_url, sort_order)
      WHERE NOT EXISTS (SELECT 1 FROM "site_teachers")
    `);
    await queryRunner.query(`ALTER TABLE "books" ADD COLUMN IF NOT EXISTS "file_url" text`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "books" DROP COLUMN IF EXISTS "file_url"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "site_teachers"`);
  }
}
