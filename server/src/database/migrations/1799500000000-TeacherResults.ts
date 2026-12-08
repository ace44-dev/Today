import type { MigrationInterface, QueryRunner } from 'typeorm';

/** O'qituvchi yuklagan natijalar (sertifikat/olimpiada), tekshiruv belgisi va ogohlantirishlar — mock'dan bazaga. */
export class TeacherResults1799500000000 implements MigrationInterface {
  name = 'TeacherResults1799500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "teacher_results" (
        "id" SERIAL PRIMARY KEY,
        "teacher_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "teacher_name" varchar(150) NOT NULL,
        "student_name" varchar(150) NOT NULL,
        "group_name" varchar(200) NOT NULL DEFAULT '',
        "type_id" varchar(12) NOT NULL CHECK ("type_id" IN ('cefr', 'ielts', 'toefl', 'milliy', 'olimpiada', 'boshqa')),
        "score" varchar(60) NOT NULL,
        "organization" varchar(150) NOT NULL DEFAULT '',
        "certificate_no" varchar(80) NOT NULL DEFAULT '',
        "exam_date" date NOT NULL,
        "note" text NOT NULL DEFAULT '',
        "file_url" text NOT NULL,
        "file_name" varchar(200) NOT NULL DEFAULT '',
        "kpi" integer NOT NULL,
        "flag_reason" text,
        "flag_by" varchar(150),
        "flag_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX "IDX_teacher_results_teacher" ON "teacher_results"("teacher_id");
      CREATE TABLE "teacher_result_warnings" (
        "id" SERIAL PRIMARY KEY,
        "teacher_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "result_id" integer NOT NULL REFERENCES "teacher_results"("id") ON DELETE CASCADE,
        "message" text NOT NULL,
        "read" boolean NOT NULL DEFAULT false,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX "IDX_teacher_result_warnings_teacher" ON "teacher_result_warnings"("teacher_id");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "teacher_result_warnings", "teacher_results"`);
  }
}
