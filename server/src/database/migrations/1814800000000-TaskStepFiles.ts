import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Vazifa bosqichiga rasm, video, PDF va Office fayllarni biriktirish: [{ url, name }]. */
export class TaskStepFiles1814800000000 implements MigrationInterface {
  name = 'TaskStepFiles1814800000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE task_steps ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE task_steps DROP COLUMN IF EXISTS attachments`);
  }
}
