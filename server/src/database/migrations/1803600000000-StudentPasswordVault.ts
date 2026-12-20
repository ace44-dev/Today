import { MigrationInterface, QueryRunner } from 'typeorm';

/** Menejer o'quvchi parolini ko'ra olishi uchun shifrlangan nusxa (AES-GCM). NULL = ko'rsatib bo'lmaydi (eski yoki o'quvchi o'zi almashtirgan). */
export class StudentPasswordVault1803600000000 implements MigrationInterface {
  name = 'StudentPasswordVault1803600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE school_students ADD COLUMN IF NOT EXISTS password_enc text`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE school_students DROP COLUMN IF EXISTS password_enc`);
  }
}
