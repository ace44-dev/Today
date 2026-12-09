import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * O'quvchi do'koni katalogi: tovar rasmi, toifa va ombordagi soni.
 * `stock` NULL bo'lsa — cheklanmagan (masalan, «Bepul dars»).
 */
export class ShopCatalog1799700000000 implements MigrationInterface {
  name = 'ShopCatalog1799700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "shop_items"
        ADD COLUMN "image_url" varchar(255),
        ADD COLUMN "category" varchar(60) NOT NULL DEFAULT '',
        ADD COLUMN "stock" integer CHECK ("stock" IS NULL OR "stock" >= 0)
    `);
    await queryRunner.query(`
      UPDATE "shop_items" SET "category" = CASE
        WHEN "title" IN ('Bepul dars', 'Maxsus belgi') THEN 'Imtiyoz'
        ELSE 'Sovg‘a' END
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "shop_items" DROP COLUMN "stock", DROP COLUMN "category", DROP COLUMN "image_url"
    `);
  }
}
