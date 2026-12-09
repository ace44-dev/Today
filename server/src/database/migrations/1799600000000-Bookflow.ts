import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kitob oqimi (filial → ombor → tipografiya → ombor → filial): so'rovlar, yuborilgan kitoblar,
 * tipografiya buyurtmalari va kitob harakatlari — mock'dan bazaga.
 * Qoldiq alohida saqlanmaydi: u `bf_movements` yig'indisidan hisoblanadi.
 */
export class Bookflow1799600000000 implements MigrationInterface {
  name = 'Bookflow1799600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "bf_requests" (
        "id" SERIAL PRIMARY KEY,
        "branch_id" varchar(120) NOT NULL,
        "branch_name" varchar(120) NOT NULL,
        "note" text NOT NULL DEFAULT '',
        "cancelled" boolean NOT NULL DEFAULT false,
        "created_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX "IDX_bf_requests_branch" ON "bf_requests"("branch_id");
      CREATE TABLE "bf_request_lines" (
        "request_id" integer NOT NULL REFERENCES "bf_requests"("id") ON DELETE CASCADE,
        "book_id" integer NOT NULL REFERENCES "books"("id") ON DELETE RESTRICT,
        "quantity" integer NOT NULL CHECK ("quantity" > 0),
        PRIMARY KEY ("request_id", "book_id")
      );
      CREATE TABLE "bf_shipments" (
        "id" SERIAL PRIMARY KEY,
        "request_id" integer NOT NULL REFERENCES "bf_requests"("id") ON DELETE RESTRICT,
        "branch_id" varchar(120) NOT NULL,
        "shipped_at" timestamptz NOT NULL DEFAULT now(),
        "due_date" date NOT NULL,
        "received_at" timestamptz,
        "paid_at" timestamptz
      );
      CREATE INDEX "IDX_bf_shipments_request" ON "bf_shipments"("request_id");
      CREATE INDEX "IDX_bf_shipments_branch" ON "bf_shipments"("branch_id");
      CREATE TABLE "bf_shipment_lines" (
        "shipment_id" integer NOT NULL REFERENCES "bf_shipments"("id") ON DELETE CASCADE,
        "book_id" integer NOT NULL REFERENCES "books"("id") ON DELETE RESTRICT,
        "quantity" integer NOT NULL CHECK ("quantity" > 0),
        "unit_price" numeric(14,2) NOT NULL DEFAULT 0,
        PRIMARY KEY ("shipment_id", "book_id")
      );
      CREATE TABLE "bf_print_orders" (
        "id" SERIAL PRIMARY KEY,
        "status" varchar(12) NOT NULL DEFAULT 'new' CHECK ("status" IN ('new', 'preparing', 'ready', 'delivering', 'delivered')),
        "note" text NOT NULL DEFAULT '',
        "received_at" timestamptz,
        "created_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE "bf_print_order_lines" (
        "print_order_id" integer NOT NULL REFERENCES "bf_print_orders"("id") ON DELETE CASCADE,
        "book_id" integer NOT NULL REFERENCES "books"("id") ON DELETE RESTRICT,
        "quantity" integer NOT NULL CHECK ("quantity" > 0),
        PRIMARY KEY ("print_order_id", "book_id")
      );
      CREATE TABLE "bf_print_order_requests" (
        "print_order_id" integer NOT NULL REFERENCES "bf_print_orders"("id") ON DELETE CASCADE,
        "request_id" integer NOT NULL REFERENCES "bf_requests"("id") ON DELETE CASCADE,
        PRIMARY KEY ("print_order_id", "request_id")
      );
      CREATE TABLE "bf_movements" (
        "id" SERIAL PRIMARY KEY,
        "location_id" varchar(120) NOT NULL,
        "book_id" integer NOT NULL REFERENCES "books"("id") ON DELETE RESTRICT,
        "delta" integer NOT NULL CHECK ("delta" <> 0),
        "kind" varchar(14) NOT NULL CHECK ("kind" IN ('shipment_out', 'shipment_in', 'print_in', 'handed_out', 'adjust')),
        "note" text NOT NULL DEFAULT '',
        "at" timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX "IDX_bf_movements_location" ON "bf_movements"("location_id", "book_id");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS "bf_movements", "bf_print_order_requests", "bf_print_order_lines", "bf_print_orders",
        "bf_shipment_lines", "bf_shipments", "bf_request_lines", "bf_requests"
    `);
  }
}
