import type { MigrationInterface, QueryRunner } from 'typeorm';

export class BooksModule1796300000000 implements MigrationInterface {
  name = 'BooksModule1796300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "books" (
        "id" SERIAL PRIMARY KEY,
        "title" varchar(200) NOT NULL,
        "subject" varchar(100) NOT NULL DEFAULT '',
        "grade" varchar(80) NOT NULL DEFAULT '',
        "pages" integer CHECK ("pages" IS NULL OR "pages" > 0),
        "description" text NOT NULL DEFAULT '',
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "book_orders" (
        "id" SERIAL PRIMARY KEY,
        "status" varchar(20) NOT NULL DEFAULT 'new'
          CHECK ("status" IN ('new', 'accepted', 'printing', 'ready', 'delivered', 'cancelled')),
        "due_date" date,
        "note" text NOT NULL DEFAULT '',
        "paid_amount" numeric(14, 2) NOT NULL DEFAULT 0 CHECK ("paid_amount" >= 0),
        "created_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_book_orders_status" ON "book_orders" ("status", "created_at")`);

    await queryRunner.query(`
      CREATE TABLE "book_order_items" (
        "id" SERIAL PRIMARY KEY,
        "order_id" integer NOT NULL REFERENCES "book_orders"("id") ON DELETE CASCADE,
        "book_id" integer NOT NULL REFERENCES "books"("id") ON DELETE RESTRICT,
        "quantity" integer NOT NULL CHECK ("quantity" > 0),
        "unit_price" numeric(14, 2) CHECK ("unit_price" IS NULL OR "unit_price" >= 0)
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_book_order_items_order" ON "book_order_items" ("order_id")`);

    await queryRunner.query(`
      CREATE TABLE "book_order_events" (
        "id" SERIAL PRIMARY KEY,
        "order_id" integer NOT NULL REFERENCES "book_orders"("id") ON DELETE CASCADE,
        "status" varchar(20) NOT NULL,
        "note" text NOT NULL DEFAULT '',
        "user_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_book_order_events_order" ON "book_order_events" ("order_id")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "book_order_events"`);
    await queryRunner.query(`DROP TABLE "book_order_items"`);
    await queryRunner.query(`DROP TABLE "book_orders"`);
    await queryRunner.query(`DROP TABLE "books"`);
  }
}
