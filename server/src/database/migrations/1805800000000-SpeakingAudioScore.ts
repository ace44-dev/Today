import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Speaking: AI audioni to'g'ridan-to'g'ri eshitib bergan ball va izoh (matn bilan birga, bir chaqiruvda).
 * Faqat taklif: yakuniy ballni imtihonchi tasdiqlaydi. Ustunlar bo'sh bo'lsa ball matn orqali (eski oqim) hisoblanadi.
 */
export class SpeakingAudioScore1805800000000 implements MigrationInterface {
  name = 'SpeakingAudioScore1805800000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE exam_speaking_recordings ADD COLUMN IF NOT EXISTS ai_score integer`);
    await q.query(`ALTER TABLE exam_speaking_recordings ADD COLUMN IF NOT EXISTS ai_comment text`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE exam_speaking_recordings DROP COLUMN IF EXISTS ai_comment`);
    await q.query(`ALTER TABLE exam_speaking_recordings DROP COLUMN IF EXISTS ai_score`);
  }
}
