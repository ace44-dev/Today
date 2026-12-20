import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Yozma javoblarga AI avtomatik taklif ballari: topshirilganda fon rejimda yoziladi, imtihonchi tasdiqlaguncha yakuniy emas. */
export class ExamAiAuto1805500000000 implements MigrationInterface {
  name = 'ExamAiAuto1805500000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE exam_sittings ADD COLUMN IF NOT EXISTS ai_scores jsonb`);
    await q.query(`ALTER TABLE exam_sittings ADD COLUMN IF NOT EXISTS ai_status text`);
    await q.query(`ALTER TABLE exam_sittings ADD COLUMN IF NOT EXISTS ai_graded_at timestamptz`);
    await q.query(`ALTER TABLE exam_sittings DROP CONSTRAINT IF EXISTS exam_sittings_ai_status_check`);
    await q.query(`ALTER TABLE exam_sittings ADD CONSTRAINT exam_sittings_ai_status_check CHECK (ai_status IS NULL OR ai_status IN ('pending','done','failed'))`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE exam_sittings DROP CONSTRAINT IF EXISTS exam_sittings_ai_status_check`);
    await q.query(`ALTER TABLE exam_sittings DROP COLUMN IF EXISTS ai_graded_at`);
    await q.query(`ALTER TABLE exam_sittings DROP COLUMN IF EXISTS ai_status`);
    await q.query(`ALTER TABLE exam_sittings DROP COLUMN IF EXISTS ai_scores`);
  }
}
