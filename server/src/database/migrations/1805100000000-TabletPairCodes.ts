import { MigrationInterface, QueryRunner } from 'typeorm';

/** Planshetni bir martalik kod bilan ulash: imtihonchi kod yaratadi, qurilma kodni kiritib filial planshet hisobiga kiradi. */
export class TabletPairCodes1805100000000 implements MigrationInterface {
  name = 'TabletPairCodes1805100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "tablet_pair_codes" (
        "code" varchar(12) PRIMARY KEY,
        "filial_id" integer NOT NULL REFERENCES "filials"("id") ON DELETE CASCADE,
        "created_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "expires_at" timestamptz NOT NULL,
        "used_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "tablet_pair_codes"`);
  }
}
