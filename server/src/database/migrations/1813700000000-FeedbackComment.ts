import type { MigrationInterface, QueryRunner } from 'typeorm';

/** O'quvchi so'rovnomasiga ixtiyoriy matn: shikoyat yoki fikr. Xodim kartasida (HR, Yoshulli) ko'rinadi. */
export class FeedbackComment1813700000000 implements MigrationInterface {
  name = 'FeedbackComment1813700000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE feedback_responses ADD COLUMN IF NOT EXISTS comment text CHECK (comment IS NULL OR char_length(comment) <= 1000)`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE feedback_responses DROP COLUMN IF EXISTS comment`);
  }
}
