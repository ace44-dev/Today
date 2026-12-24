import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kechikish jarimasining katta pog'onasi (superadmin, Jarimalar):
 * bir kunda `late_big_after_min` daqiqa yoki undan ko'p kech qolsa, daqiqalik jarima o'rniga bitta `late_big_penalty`.
 */
export class HrLateThreshold1810100000000 implements MigrationInterface {
  name = 'HrLateThreshold1810100000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE hr_pay_settings
        ADD COLUMN IF NOT EXISTS late_big_after_min integer,
        ADD COLUMN IF NOT EXISTS late_big_penalty numeric(14,2);
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE hr_pay_settings DROP COLUMN IF EXISTS late_big_penalty, DROP COLUMN IF EXISTS late_big_after_min;`);
  }
}
