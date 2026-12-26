import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Sinov testi rejasi: HR har mavzudan (qabul varag'i) nechta savol olinishini yozadi. */
export class ProbationTestPlan1811400000000 implements MigrationInterface {
  name = 'ProbationTestPlan1811400000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE hr_probations ADD COLUMN IF NOT EXISTS test_plan jsonb`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE hr_probations DROP COLUMN IF EXISTS test_plan`);
  }
}
