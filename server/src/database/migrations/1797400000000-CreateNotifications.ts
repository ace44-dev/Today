import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateNotifications1797400000000 implements MigrationInterface {
  name = 'CreateNotifications1797400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "notifications" (
        "id" SERIAL PRIMARY KEY,
        "student_id" uuid NOT NULL REFERENCES "student_intakes"("id") ON DELETE CASCADE,
        "kind" varchar(40) NOT NULL,
        "phone" varchar(40) NOT NULL DEFAULT '',
        "message" text NOT NULL,
        "provider" varchar(20) NOT NULL,
        "status" varchar(20) NOT NULL
          CHECK ("status" IN ('sent', 'logged', 'failed', 'skipped')),
        "error" text NOT NULL DEFAULT '',
        "created_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_notifications_student_kind" ON "notifications" ("student_id", "kind", "created_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "notifications"`);
  }
}
