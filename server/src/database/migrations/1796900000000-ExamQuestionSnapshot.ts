import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ExamQuestionSnapshot1796900000000 implements MigrationInterface {
  name = 'ExamQuestionSnapshot1796900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Planshetga biriktirilganda tuzilgan 30 savol (to'g'ri javoblar bilan).
    await queryRunner.query(`ALTER TABLE "student_intakes" ADD "test_questions" jsonb`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "student_intakes" DROP COLUMN "test_questions"`);
  }
}
