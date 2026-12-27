import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Vazifaga rasm biriktirish: `/uploads/<nom>` yo'llari ro'yxati (rasm `POST /uploads/image` bilan yuklanadi). */
export class TaskImages1813600000000 implements MigrationInterface {
  name = 'TaskImages1813600000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS images jsonb NOT NULL DEFAULT '[]'::jsonb`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE tasks DROP COLUMN IF EXISTS images`);
  }
}
