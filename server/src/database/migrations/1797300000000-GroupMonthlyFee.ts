import type { MigrationInterface, QueryRunner } from 'typeorm';

export class GroupMonthlyFee1797300000000 implements MigrationInterface {
  name = 'GroupMonthlyFee1797300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Guruhning oylik to'lov narxi (so'm). 0 — narx belgilanmagan, qarz hisoblanmaydi.
    await queryRunner.query(`
      ALTER TABLE "groups"
        ADD "monthly_fee" numeric(14, 2) NOT NULL DEFAULT 0 CHECK ("monthly_fee" >= 0)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "groups" DROP COLUMN "monthly_fee"`);
  }
}
