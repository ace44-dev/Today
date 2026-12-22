import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kitobda ikkita narx: `price` — nashriyotdan olish narxi (markaz to'laydi), `sale_price` — o'quvchiga sotish narxi.
 * Bo'sh bo'lsa sotish narxi olish narxiga teng (eski xatti-harakat). Foyda = sotish − olish.
 */
export class BookSalePrice1808400000000 implements MigrationInterface {
  name = 'BookSalePrice1808400000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE books ADD COLUMN IF NOT EXISTS sale_price numeric(14,2)`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE books DROP COLUMN IF EXISTS sale_price`);
  }
}
