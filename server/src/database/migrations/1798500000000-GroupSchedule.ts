import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Menejer guruhiga dars jadvali: [{day_of_week, start_time, end_time}] (jurnal bilan bir xil format). */
export class GroupSchedule1798500000000 implements MigrationInterface {
  name = 'GroupSchedule1798500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "groups" ADD COLUMN IF NOT EXISTS "schedule" jsonb NOT NULL DEFAULT '[]'::jsonb`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "groups" DROP COLUMN IF EXISTS "schedule"`);
  }
}
