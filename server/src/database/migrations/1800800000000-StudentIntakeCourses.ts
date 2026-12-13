import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Anketa: kurslar, fakultet va qo'shimcha telefonlar; anketani chala saqlash mumkin
 * (rozilik majburiy emas).
 */
export class StudentIntakeCourses1800800000000 implements MigrationInterface {
  name = 'StudentIntakeCourses1800800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "student_intakes"
        ADD COLUMN IF NOT EXISTS "courses" text[] NOT NULL DEFAULT '{}',
        ADD COLUMN IF NOT EXISTS "faculty" text NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS "extra_phones" jsonb NOT NULL DEFAULT '{}'::jsonb
    `);
    await queryRunner.query('ALTER TABLE "student_intakes" DROP CONSTRAINT IF EXISTS "CHK_student_intake_consent"');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "student_intakes"
        ADD CONSTRAINT "CHK_student_intake_consent" CHECK ("consent" = true) NOT VALID
    `);
    await queryRunner.query(`
      ALTER TABLE "student_intakes"
        DROP COLUMN "extra_phones", DROP COLUMN "faculty", DROP COLUMN "courses"
    `);
  }
}
