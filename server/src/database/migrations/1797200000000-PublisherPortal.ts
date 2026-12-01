import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Nashriyot portalini haqiqiy ma'lumotlarga ulash uchun:
 * - kitoblarga katalog narxi, turkum va muqova;
 * - buyurtmalarga filial va mijoz (o'quvchi) maydonlari;
 * - "yetkazilmoqda" bosqichi;
 * - filiallar kesimidagi to'lovlar jurnali.
 */
export class PublisherPortal1797200000000 implements MigrationInterface {
  name = 'PublisherPortal1797200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "books"
        ADD "price" numeric(14, 2) CHECK ("price" IS NULL OR "price" >= 0),
        ADD "category" varchar(60) NOT NULL DEFAULT '',
        ADD "cover_text" varchar(120) NOT NULL DEFAULT '',
        ADD "cover_color" varchar(20) NOT NULL DEFAULT '',
        ADD "cover_image" text
    `);

    await queryRunner.query(`
      ALTER TABLE "book_orders"
        ADD "customer_name" varchar(180) NOT NULL DEFAULT '',
        ADD "customer_phone" varchar(40) NOT NULL DEFAULT '',
        ADD "branch" varchar(120) NOT NULL DEFAULT ''
    `);

    await queryRunner.query(`ALTER TABLE "book_orders" DROP CONSTRAINT IF EXISTS "book_orders_status_check"`);
    await queryRunner.query(`
      ALTER TABLE "book_orders" ADD CONSTRAINT "book_orders_status_check"
      CHECK ("status" IN ('new', 'accepted', 'printing', 'ready', 'delivering', 'delivered', 'cancelled'))
    `);

    await queryRunner.query(`
      CREATE TABLE "book_payments" (
        "id" SERIAL PRIMARY KEY,
        "branch" varchar(120) NOT NULL,
        "amount" numeric(14, 2) NOT NULL CHECK ("amount" > 0),
        "paid_at" date NOT NULL DEFAULT current_date,
        "note" varchar(160) NOT NULL DEFAULT '',
        "order_id" integer REFERENCES "book_orders"("id") ON DELETE SET NULL,
        "created_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_book_payments_branch" ON "book_payments" ("branch", "paid_at")`);

    // Eski buyurtmalarning to'langan summasi jurnalga ko'chiriladi (hisob-kitob mos kelishi uchun).
    await queryRunner.query(`
      INSERT INTO "book_payments" ("branch", "amount", "paid_at", "note", "order_id")
      SELECT 'Markaz', "paid_amount", "updated_at"::date, 'Avvalgi to‘lov', "id"
      FROM "book_orders" WHERE "paid_amount" > 0
    `);
    await queryRunner.query(`UPDATE "book_orders" SET "branch" = 'Markaz' WHERE "branch" = ''`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "book_payments"`);
    await queryRunner.query(`UPDATE "book_orders" SET "status" = 'ready' WHERE "status" = 'delivering'`);
    await queryRunner.query(`ALTER TABLE "book_orders" DROP CONSTRAINT IF EXISTS "book_orders_status_check"`);
    await queryRunner.query(`
      ALTER TABLE "book_orders" ADD CONSTRAINT "book_orders_status_check"
      CHECK ("status" IN ('new', 'accepted', 'printing', 'ready', 'delivered', 'cancelled'))
    `);
    await queryRunner.query(`
      ALTER TABLE "book_orders"
        DROP COLUMN "branch", DROP COLUMN "customer_phone", DROP COLUMN "customer_name"
    `);
    await queryRunner.query(`
      ALTER TABLE "books"
        DROP COLUMN "cover_image", DROP COLUMN "cover_color", DROP COLUMN "cover_text",
        DROP COLUMN "category", DROP COLUMN "price"
    `);
  }
}
