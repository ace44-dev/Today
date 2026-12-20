import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Speaking savollarining AI ovozi (ElevenLabs). Audio savol matnining SHA-256 xeshi bo'yicha saqlanadi:
 * varaq tahrirlanib qayta yozilsa ham audio yo'qolmaydi, bir xil matn uchun kredit ikki marta sarflanmaydi.
 */
export class SpeakingPromptAudio1805600000000 implements MigrationInterface {
  name = 'SpeakingPromptAudio1805600000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE IF NOT EXISTS speaking_prompt_audio (
      prompt_hash text PRIMARY KEY,
      audio_url text NOT NULL,
      voice_id text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS speaking_prompt_audio`);
  }
}
