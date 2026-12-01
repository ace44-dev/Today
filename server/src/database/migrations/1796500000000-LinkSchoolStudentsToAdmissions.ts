import type { MigrationInterface, QueryRunner } from 'typeorm';

export class LinkSchoolStudentsToAdmissions1796500000000 implements MigrationInterface {
  name = 'LinkSchoolStudentsToAdmissions1796500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "school_students"
        ADD COLUMN "intake_id" uuid,
        ADD CONSTRAINT "FK_school_students_intake"
          FOREIGN KEY ("intake_id") REFERENCES "student_intakes"("id") ON DELETE SET NULL;
      CREATE UNIQUE INDEX "IDX_school_students_intake" ON "school_students" ("intake_id")
        WHERE "intake_id" IS NOT NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX "IDX_school_students_intake";
      ALTER TABLE "school_students"
        DROP CONSTRAINT "FK_school_students_intake",
        DROP COLUMN "intake_id";
    `);
  }
}
