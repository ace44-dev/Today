import { MigrationInterface, QueryRunner } from 'typeorm';

/** Yuz namunasini kim yuklagan: HR ('hr') yoki xodimning o'zi Mini App'da jonli tekshiruv bilan ('self'). */
export class HrFaceSource1809500000000 implements MigrationInterface {
  name = 'HrFaceSource1809500000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE employees ADD COLUMN IF NOT EXISTS face_source text`);
    await queryRunner.query(`UPDATE employees SET face_source = 'hr' WHERE face_embeddings IS NOT NULL AND face_source IS NULL`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE employees DROP COLUMN IF EXISTS face_source`);
  }
}
