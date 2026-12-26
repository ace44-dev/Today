import { MigrationInterface, QueryRunner } from 'typeorm';

/** Smenaga kunlik vaqt: toq va juft kunlari turli soatda ishlaydigan xodimlar uchun (hafta kuni → boshlanish/tugash). */
export class ShiftDayTimes1812000000000 implements MigrationInterface {
  name = 'ShiftDayTimes1812000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE hr_shifts ADD COLUMN IF NOT EXISTS day_times jsonb NOT NULL DEFAULT '{}'::jsonb`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE hr_shifts DROP COLUMN IF EXISTS day_times`);
  }
}
