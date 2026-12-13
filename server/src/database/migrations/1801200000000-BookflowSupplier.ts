import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Ombor ↔ nashriyot hisobi tipografiya buyurtmalari asosida:
 *  - `bf_print_order_lines.unit_price` — buyurtma berilgan paytdagi katalog narxi (nusxa; keyin narx o'zgarsa qarz o'zgarmaydi);
 *  - `bf_supplier_payments` — ombor nashriyotga to'lagan pul (tizimda faqat raqamli kuzatuv: to'lov tugma orqali yoziladi).
 */
export class BookflowSupplier1801200000000 implements MigrationInterface {
  name = 'BookflowSupplier1801200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "bf_print_order_lines" ADD COLUMN "unit_price" numeric(14,2) NOT NULL DEFAULT 0;
      UPDATE "bf_print_order_lines" l SET "unit_price" = COALESCE(b."price", 0) FROM "books" b WHERE b."id" = l."book_id";

      CREATE TABLE "bf_supplier_payments" (
        "id" SERIAL PRIMARY KEY,
        "amount" numeric(14,2) NOT NULL CHECK ("amount" > 0),
        "paid_on" date NOT NULL DEFAULT current_date,
        "note" text NOT NULL DEFAULT '',
        "created_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "voided_at" timestamptz,
        "voided_by" integer REFERENCES "users"("id") ON DELETE SET NULL
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS "bf_supplier_payments";
      ALTER TABLE "bf_print_order_lines" DROP COLUMN "unit_price";
    `);
  }
}
