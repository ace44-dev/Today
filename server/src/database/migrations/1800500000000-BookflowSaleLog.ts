import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Pul hisobini to'ldirish:
 *  - `bf_sale_payments` — o'quvchi har safar bergan pul alohida yoziladi (qachon va qancha);
 *  - `bf_sales.voided_*` — xato yozilgan berish bekor qilinadi (kitob filialga qaytadi, yozuv qoladi);
 *  - `bf_payments.voided_by` — to'lovni kim bekor qilgani.
 * Eski `bf_sales.paid` yig'indi sifatida qoladi; mavjud yozuvlar uchun bitta to'lov qatori yaratiladi.
 */
export class BookflowSaleLog1800500000000 implements MigrationInterface {
  name = 'BookflowSaleLog1800500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "bf_sale_payments" (
        "id" SERIAL PRIMARY KEY,
        "sale_id" integer NOT NULL REFERENCES "bf_sales"("id") ON DELETE CASCADE,
        "amount" numeric(14,2) NOT NULL CHECK ("amount" > 0),
        "created_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX "IDX_bf_sale_payments_sale" ON "bf_sale_payments"("sale_id");

      INSERT INTO "bf_sale_payments" ("sale_id", "amount", "created_by", "created_at")
      SELECT "id", "paid", "created_by", "created_at" FROM "bf_sales" WHERE "paid" > 0;

      ALTER TABLE "bf_sales"
        ADD COLUMN "voided_at" timestamptz,
        ADD COLUMN "voided_by" integer REFERENCES "users"("id") ON DELETE SET NULL;
      ALTER TABLE "bf_payments"
        ADD COLUMN "voided_by" integer REFERENCES "users"("id") ON DELETE SET NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "bf_payments" DROP COLUMN IF EXISTS "voided_by";
      ALTER TABLE "bf_sales" DROP COLUMN IF EXISTS "voided_by", DROP COLUMN IF EXISTS "voided_at";
      DROP TABLE IF EXISTS "bf_sale_payments";
    `);
  }
}
