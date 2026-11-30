import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateStudentIntakes1796039181963 implements MigrationInterface {
  name = 'CreateStudentIntakes1796039181963';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "student_intakes" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "full_name" text NOT NULL,
        "phone1" text NOT NULL DEFAULT '',
        "phone2" text NOT NULL DEFAULT '',
        "birth_date" text NOT NULL DEFAULT '',
        "district" text NOT NULL DEFAULT '',
        "mahalla" text NOT NULL DEFAULT '',
        "street" text NOT NULL DEFAULT '',
        "house_no" text NOT NULL DEFAULT '',
        "school" text NOT NULL DEFAULT '',
        "grade" text NOT NULL DEFAULT '',
        "father_name" text NOT NULL DEFAULT '',
        "father_job" text NOT NULL DEFAULT '',
        "father_phone" text NOT NULL DEFAULT '',
        "mother_name" text NOT NULL DEFAULT '',
        "mother_job" text NOT NULL DEFAULT '',
        "mother_phone" text NOT NULL DEFAULT '',
        "subjects" text[] NOT NULL DEFAULT '{}',
        "medium" text NOT NULL DEFAULT '',
        "goal" text NOT NULL DEFAULT '',
        "source" text NOT NULL DEFAULT '',
        "consent" boolean NOT NULL DEFAULT false,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "CHK_student_intake_name" CHECK (length(btrim("full_name")) > 0),
        CONSTRAINT "CHK_student_intake_consent" CHECK ("consent" = true)
      )
    `);
    await queryRunner.query(
      'CREATE INDEX "IDX_student_intakes_created_at" ON "student_intakes" ("created_at")',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX "IDX_student_intakes_created_at"');
    await queryRunner.query('DROP TABLE "student_intakes"');
  }
}
