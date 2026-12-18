import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Har imtihon uchun alohida login va parol (o'quvchi paneli kodi `TD-...` dan boshqa): imtihon yaratilganda har o'quvchiga
 * shu imtihon uchun `IM-XXXXX` beriladi. Parol bcrypt xesh (kirish uchun) va shifrlangan nusxa (imtihonchi ko'rishi uchun).
 */
export class ExamSittingLogin1804100000000 implements MigrationInterface {
  name = 'ExamSittingLogin1804100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE exam_sittings ADD COLUMN IF NOT EXISTS login_code varchar(12), ADD COLUMN IF NOT EXISTS password_hash text, ADD COLUMN IF NOT EXISTS password_enc text`);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_exam_sittings_login_code" ON exam_sittings (upper(login_code)) WHERE login_code IS NOT NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_exam_sittings_login_code"`);
    await queryRunner.query(`ALTER TABLE exam_sittings DROP COLUMN IF EXISTS login_code, DROP COLUMN IF EXISTS password_hash, DROP COLUMN IF EXISTS password_enc`);
  }
}
