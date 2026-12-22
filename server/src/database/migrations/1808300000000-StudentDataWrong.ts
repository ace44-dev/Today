import { MigrationInterface, QueryRunner } from 'typeorm';

/** Moliyachi suhbatda o'quvchi ma'lumoti noto'g'ri deb belgilaydi: sabab, kim va qachon, qaytarib olingan anketa KPI'si. */
export class StudentDataWrong1808300000000 implements MigrationInterface {
  name = 'StudentDataWrong1808300000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE student_intakes
        ADD COLUMN IF NOT EXISTS data_wrong_at timestamptz,
        ADD COLUMN IF NOT EXISTS data_wrong_by integer,
        ADD COLUMN IF NOT EXISTS data_wrong_note text,
        ADD COLUMN IF NOT EXISTS data_wrong_kpi integer
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE student_intakes
        DROP COLUMN IF EXISTS data_wrong_at, DROP COLUMN IF EXISTS data_wrong_by,
        DROP COLUMN IF EXISTS data_wrong_note, DROP COLUMN IF EXISTS data_wrong_kpi
    `);
  }
}
