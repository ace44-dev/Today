import { MigrationInterface, QueryRunner } from 'typeorm';

/** Xodimning yuz izlari (SFace, 128 o'lchamli normallangan vektorlar): o'z serverimizda solishtirish uchun. */
export class HrFaceEmbeddings1809100000000 implements MigrationInterface {
  name = 'HrFaceEmbeddings1809100000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE employees ADD COLUMN IF NOT EXISTS face_embeddings jsonb`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE employees DROP COLUMN IF EXISTS face_embeddings`);
  }
}
