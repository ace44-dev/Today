import { MigrationInterface, QueryRunner } from 'typeorm';

/** Smenadagi tanaffus (ovqatlanish) vaqti: ishlangan vaqtdan chiqariladi, kechikishga ta'sir qilmaydi. */
export class HrShiftBreak1809600000000 implements MigrationInterface {
  name = 'HrShiftBreak1809600000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE hr_shifts ADD COLUMN IF NOT EXISTS break_start time, ADD COLUMN IF NOT EXISTS break_end time`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE hr_shifts DROP COLUMN IF EXISTS break_start, DROP COLUMN IF EXISTS break_end`);
  }
}
