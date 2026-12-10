import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Daraja testi: imtihonchi vaqt chegarasini va har darajada o'tish uchun
 * minimal to'g'ri javoblar sonini belgilaydi. `test_started_at` — o'quvchi
 * planshetda "Testni boshlash"ni bosgan payt (taymer shundan boshlanadi).
 */
export class ExamTimeLimit1800100000000 implements MigrationInterface {
  name = 'ExamTimeLimit1800100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "student_intakes"
        ADD COLUMN "test_time_limit_min" smallint,
        ADD COLUMN "test_min_correct" smallint,
        ADD COLUMN "test_started_at" timestamptz
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "student_intakes"
        DROP COLUMN "test_time_limit_min",
        DROP COLUMN "test_min_correct",
        DROP COLUMN "test_started_at"
    `);
  }
}
