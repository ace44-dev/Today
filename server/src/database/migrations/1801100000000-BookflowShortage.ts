import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Qabulda kamomad: filial yuborilgan kitobni, ombor esa tipografiya yetkazganini sanab qabul qiladi.
 * `received_quantity` NULL bo'lsa, hali qabul qilinmagan yoki to'liq qabul qilingan (eski yozuvlar) deb hisoblanadi.
 * Kamomadda sabab (`receive_note`) yoziladi.
 */
export class BookflowShortage1801100000000 implements MigrationInterface {
  name = 'BookflowShortage1801100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "bf_shipment_lines" ADD COLUMN "received_quantity" integer CHECK ("received_quantity" >= 0);
      ALTER TABLE "bf_shipments" ADD COLUMN "receive_note" text NOT NULL DEFAULT '';
      ALTER TABLE "bf_print_order_lines" ADD COLUMN "received_quantity" integer CHECK ("received_quantity" >= 0);
      ALTER TABLE "bf_print_orders" ADD COLUMN "receive_note" text NOT NULL DEFAULT '';
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "bf_print_orders" DROP COLUMN "receive_note";
      ALTER TABLE "bf_print_order_lines" DROP COLUMN "received_quantity";
      ALTER TABLE "bf_shipments" DROP COLUMN "receive_note";
      ALTER TABLE "bf_shipment_lines" DROP COLUMN "received_quantity";
    `);
  }
}
