import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Speaking: o'quvchining planshetda yozgan javoblari. Fayl yopiq papkada (ochiq /uploads emas), bu yerda faqat meta va matn.
 * Har (topshirish, savol) uchun bitta yozuv: qayta yozilsa almashadi.
 */
export class SpeakingRecordings1805700000000 implements MigrationInterface {
  name = 'SpeakingRecordings1805700000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE IF NOT EXISTS exam_speaking_recordings (
      id serial PRIMARY KEY,
      sitting_id integer NOT NULL REFERENCES exam_sittings(id) ON DELETE CASCADE,
      question_id integer NOT NULL,
      file_name text NOT NULL,
      mime text NOT NULL,
      bytes integer NOT NULL,
      duration_sec integer,
      transcript text,
      transcript_status text NOT NULL DEFAULT 'pending' CHECK (transcript_status IN ('pending','done','failed')),
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (sitting_id, question_id)
    )`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS exam_speaking_recordings`);
  }
}
