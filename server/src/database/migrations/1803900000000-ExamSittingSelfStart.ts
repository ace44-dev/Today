import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Imtihonda o'quvchi o'zi kirib boshlaydi: to'liq ekrandan chiqish ogohlantirishlari soni (`violations`) va
 * 3 ogohlantirishdan keyin imtihondan chiqarilganini bildiruvchi `ended = 'kicked'`.
 */
export class ExamSittingSelfStart1803900000000 implements MigrationInterface {
  name = 'ExamSittingSelfStart1803900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE exam_sittings ADD COLUMN IF NOT EXISTS violations smallint NOT NULL DEFAULT 0`);
    await queryRunner.query(`ALTER TABLE exam_sittings DROP CONSTRAINT IF EXISTS exam_sittings_ended_check`);
    await queryRunner.query(
      `ALTER TABLE exam_sittings ADD CONSTRAINT exam_sittings_ended_check CHECK (ended IS NULL OR ended IN ('completed', 'time', 'kicked'))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`UPDATE exam_sittings SET ended = 'completed' WHERE ended = 'kicked'`);
    await queryRunner.query(`ALTER TABLE exam_sittings DROP CONSTRAINT IF EXISTS exam_sittings_ended_check`);
    await queryRunner.query(
      `ALTER TABLE exam_sittings ADD CONSTRAINT exam_sittings_ended_check CHECK (ended IS NULL OR ended IN ('completed', 'time'))`,
    );
    await queryRunner.query(`ALTER TABLE exam_sittings DROP COLUMN IF EXISTS violations`);
  }
}
