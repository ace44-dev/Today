import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Xodim mashq urinishlari: rasmiy natijaga kirmaydi, lekin "oldin ishlangan varaq" hisobiga kiradi. */
export class HrExamPractice1807600000000 implements MigrationInterface {
  name = 'HrExamPractice1807600000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE hr_exam_attempts ADD COLUMN IF NOT EXISTS practice boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS hr_exam_attempts_emp_paper_idx ON hr_exam_attempts (employee_id, paper_id)`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS hr_exam_attempts_emp_paper_idx`);
    await queryRunner.query(`ALTER TABLE hr_exam_attempts DROP COLUMN IF EXISTS practice`);
  }
}
