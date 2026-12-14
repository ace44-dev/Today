import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Birinchi oy to'lovi: moliyachi qo'lda kiritadi (kunlar bo'yicha taklifdan). Ikkinchi oydan to'liq oylik narx. */
export class FirstMonthFee1802300000000 implements MigrationInterface {
  name = 'FirstMonthFee1802300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE group_members
      ADD COLUMN IF NOT EXISTS first_month_fee numeric(12,2),
      ADD COLUMN IF NOT EXISTS first_month_by integer REFERENCES users(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS first_month_at timestamptz`);
    await queryRunner.query(`ALTER TABLE group_members ADD CONSTRAINT "CHK_group_members_first_month_fee" CHECK (first_month_fee IS NULL OR first_month_fee >= 0)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE group_members DROP CONSTRAINT IF EXISTS "CHK_group_members_first_month_fee"`);
    await queryRunner.query(`ALTER TABLE group_members DROP COLUMN IF EXISTS first_month_at, DROP COLUMN IF EXISTS first_month_by, DROP COLUMN IF EXISTS first_month_fee`);
  }
}
