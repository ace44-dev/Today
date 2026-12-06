import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Nashriyot hisob-kitobi: to'lov qaysi buyurtmalarga taqsimlanganini saqlash
 * (to'lovni tahrirlash/qaytarish uchun) va kitob tannarxi.
 */
export class PublisherAccounting1798800000000 implements MigrationInterface {
  name = 'PublisherAccounting1798800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "book_payment_allocations" (
        "id" SERIAL PRIMARY KEY,
        "payment_id" integer NOT NULL REFERENCES "book_payments"("id") ON DELETE CASCADE,
        "order_id" integer NOT NULL REFERENCES "book_orders"("id") ON DELETE CASCADE,
        "amount" numeric(14, 2) NOT NULL CHECK ("amount" > 0)
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_book_payment_alloc_payment" ON "book_payment_allocations" ("payment_id")`);
    await queryRunner.query(`
      INSERT INTO "book_payment_allocations" ("payment_id", "order_id", "amount")
      SELECT "id", "order_id", "amount" FROM "book_payments" WHERE "order_id" IS NOT NULL
    `);
    await queryRunner.query(`ALTER TABLE "books" ADD COLUMN IF NOT EXISTS "cost_price" numeric(14, 2)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "books" DROP COLUMN IF EXISTS "cost_price"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "book_payment_allocations"`);
  }
}
