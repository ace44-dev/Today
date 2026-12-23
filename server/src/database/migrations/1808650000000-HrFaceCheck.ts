import { MigrationInterface, QueryRunner } from 'typeorm';

/** Davomat selfisini xodimning namuna rasmi bilan solishtirish: namuna rasm va solishtirish natijasi. */
export class HrFaceCheck1808650000000 implements MigrationInterface {
  name = 'HrFaceCheck1808650000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE employees ADD COLUMN IF NOT EXISTS photo_ref text`);
    await queryRunner.query(`ALTER TABLE hr_attendance ADD COLUMN IF NOT EXISTS face_status text`);
    await queryRunner.query(`ALTER TABLE hr_attendance ADD COLUMN IF NOT EXISTS face_score numeric(4,3)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE hr_attendance DROP COLUMN IF EXISTS face_score, DROP COLUMN IF EXISTS face_status`);
    await queryRunner.query(`ALTER TABLE employees DROP COLUMN IF EXISTS photo_ref`);
  }
}
