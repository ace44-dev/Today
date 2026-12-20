import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * IELTS/CEFR qabul imtihoni (skill bo'yicha varaq) guruhga bog'lanmagan: abituriyent hali guruhda emas.
 * Shuning uchun imtihon yozuvi guruhsiz bo'lishi mumkin va `entrance = true` bilan belgilanadi.
 */
export class EntranceExamEvents1804000000000 implements MigrationInterface {
  name = 'EntranceExamEvents1804000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE exam_events ALTER COLUMN group_id DROP NOT NULL`);
    await queryRunner.query(`ALTER TABLE exam_events ADD COLUMN IF NOT EXISTS entrance boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`ALTER TABLE exam_events ADD CONSTRAINT exam_events_entrance_group_check CHECK (entrance = (group_id IS NULL))`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_exam_events_entrance_paper_date" ON exam_events (paper_id, exam_date) WHERE entrance AND paper_id IS NOT NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_exam_events_entrance_paper_date"`);
    await queryRunner.query(`ALTER TABLE exam_events DROP CONSTRAINT IF EXISTS exam_events_entrance_group_check`);
    await queryRunner.query(`DELETE FROM exam_events WHERE entrance`);
    await queryRunner.query(`ALTER TABLE exam_events DROP COLUMN IF EXISTS entrance`);
    await queryRunner.query(`ALTER TABLE exam_events ALTER COLUMN group_id SET NOT NULL`);
  }
}
