import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kitob oqimida pul harakati:
 *  - `bf_sales` — filial kitobni o'quvchiga berdi (kim, narx, olingan pul; qisman to'lov mumkin);
 *  - `bf_payments` — filial ombor mudiriga topshirgan pul (faqat ombor mudiri yozadi; bekor qilinsa `voided_at`).
 * Yuborma qarzi endi yuborma narxi − topshirilgan pul (eng eski yubormadan boshlab yopiladi).
 * Eski "to'landi" belgisi (`bf_shipments.paid_at`) to'lov yozuviga ko'chiriladi.
 */
export class BookflowMoney1800900000000 implements MigrationInterface {
  name = 'BookflowMoney1800900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "bf_sales" (
        "id" SERIAL PRIMARY KEY,
        "branch_id" varchar(120) NOT NULL,
        "student_id" integer REFERENCES "school_students"("id") ON DELETE SET NULL,
        "student_name" varchar(180) NOT NULL,
        "book_id" integer NOT NULL REFERENCES "books"("id") ON DELETE RESTRICT,
        "quantity" integer NOT NULL CHECK ("quantity" > 0),
        "unit_price" numeric(14,2) NOT NULL CHECK ("unit_price" >= 0),
        "paid" numeric(14,2) NOT NULL DEFAULT 0 CHECK ("paid" >= 0),
        "note" text NOT NULL DEFAULT '',
        "created_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CHECK ("paid" <= "unit_price" * "quantity")
      );
      CREATE INDEX "IDX_bf_sales_branch" ON "bf_sales"("branch_id", "created_at");
      CREATE INDEX "IDX_bf_sales_student" ON "bf_sales"("student_id");

      CREATE TABLE "bf_payments" (
        "id" SERIAL PRIMARY KEY,
        "branch_id" varchar(120) NOT NULL,
        "amount" numeric(14,2) NOT NULL CHECK ("amount" > 0),
        "paid_on" date NOT NULL,
        "note" text NOT NULL DEFAULT '',
        "created_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "voided_at" timestamptz
      );
      CREATE INDEX "IDX_bf_payments_branch" ON "bf_payments"("branch_id", "paid_on");

      INSERT INTO "bf_payments" ("branch_id", "amount", "paid_on", "note")
      SELECT s."branch_id", SUM(l."quantity" * l."unit_price"), (s."paid_at" AT TIME ZONE 'Asia/Tashkent')::date,
             'Avvalgi “to‘landi” belgisi: YU-' || s."id"
      FROM "bf_shipments" s JOIN "bf_shipment_lines" l ON l."shipment_id" = s."id"
      WHERE s."paid_at" IS NOT NULL
      GROUP BY s."id", s."branch_id", s."paid_at"
      HAVING SUM(l."quantity" * l."unit_price") > 0;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "bf_payments", "bf_sales"`);
  }
}
