import type { MigrationInterface, QueryRunner } from 'typeorm';

/** O'qituvchi ↔ administratsiya/yurist suhbatlari va apellyatsiya yozishmalari — mock'dan bazaga. */
export class Messages1799800000000 implements MigrationInterface {
  name = 'Messages1799800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "message_threads" (
        "id" SERIAL PRIMARY KEY,
        "kind" varchar(8) NOT NULL CHECK ("kind" IN ('general', 'appeal', 'legal')),
        "subject" varchar(200) NOT NULL,
        "teacher_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "teacher_name" varchar(150) NOT NULL,
        "status" varchar(6) NOT NULL DEFAULT 'open' CHECK ("status" IN ('open', 'closed')),
        "ref_id" varchar(40),
        "teacher_seen_at" timestamptz NOT NULL DEFAULT now(),
        "staff_seen_at" timestamptz NOT NULL DEFAULT 'epoch',
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX "IDX_message_threads_teacher" ON "message_threads"("teacher_id");
      CREATE INDEX "IDX_message_threads_ref" ON "message_threads"("kind", "ref_id");
      CREATE TABLE "message_posts" (
        "id" SERIAL PRIMARY KEY,
        "thread_id" integer NOT NULL REFERENCES "message_threads"("id") ON DELETE CASCADE,
        "side" varchar(7) NOT NULL CHECK ("side" IN ('teacher', 'staff')),
        "author_name" varchar(150) NOT NULL,
        "author_role_label" varchar(40) NOT NULL,
        "text" text NOT NULL,
        "at" timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX "IDX_message_posts_thread" ON "message_posts"("thread_id", "at");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "message_posts", "message_threads"`);
  }
}
