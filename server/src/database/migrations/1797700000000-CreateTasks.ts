import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Direktor (admin) xodimlarga bosqichma-bosqich vazifa beradi; xodim kabinetiga bildirishnoma boradi. */
export class CreateTasks1797700000000 implements MigrationInterface {
  name = 'CreateTasks1797700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "tasks" (
        "id" SERIAL PRIMARY KEY,
        "title" varchar(200) NOT NULL,
        "description" text NOT NULL DEFAULT '',
        "assignee_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "created_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "due_date" date,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_tasks_assignee" ON "tasks" ("assignee_id")`);
    await queryRunner.query(`
      CREATE TABLE "task_steps" (
        "id" SERIAL PRIMARY KEY,
        "task_id" integer NOT NULL REFERENCES "tasks"("id") ON DELETE CASCADE,
        "position" smallint NOT NULL,
        "title" varchar(200) NOT NULL,
        "completed_at" timestamptz,
        "completed_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
        UNIQUE ("task_id", "position")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "user_notifications" (
        "id" SERIAL PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "kind" varchar(40) NOT NULL,
        "title" varchar(200) NOT NULL,
        "body" text NOT NULL DEFAULT '',
        "task_id" integer REFERENCES "tasks"("id") ON DELETE CASCADE,
        "read_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_user_notifications_user" ON "user_notifications" ("user_id", "read_at", "created_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "user_notifications"`);
    await queryRunner.query(`DROP TABLE "task_steps"`);
    await queryRunner.query(`DROP TABLE "tasks"`);
  }
}
