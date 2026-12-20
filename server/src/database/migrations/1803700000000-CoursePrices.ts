import { MigrationInterface, QueryRunner } from 'typeorm';

/** Kurs narxlari (oylik, so'm): superadmin belgilaydi; suhbatda narx shundan taklif qilinadi. Nomi anketadagi kurs nomi bilan bir xil. */
export class CoursePrices1803700000000 implements MigrationInterface {
  name = 'CoursePrices1803700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS course_prices (
        course_name varchar(150) PRIMARY KEY,
        monthly_price numeric(14,0) NOT NULL DEFAULT 0 CHECK (monthly_price >= 0),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS course_prices`);
  }
}
