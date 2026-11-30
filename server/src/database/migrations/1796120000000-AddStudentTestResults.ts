import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddStudentTestResults1796120000000 implements MigrationInterface {
  name = 'AddStudentTestResults1796120000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "student_intakes" ADD "test_results" jsonb NOT NULL DEFAULT '[]'::jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "student_intakes" DROP COLUMN "test_results"`,
    );
  }
}
