import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateStudentApp1797600000000 implements MigrationInterface {
  name = 'CreateStudentApp1797600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "school_students" ADD "access_code" varchar(20)`);
    await queryRunner.query(`ALTER TABLE "school_students" ADD "password_hash" varchar(255)`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_school_students_access_code" ON "school_students" ("access_code") WHERE "access_code" IS NOT NULL`);

    await queryRunner.query(`
      CREATE TABLE "homework_submissions" (
        "id" SERIAL PRIMARY KEY,
        "student_id" integer NOT NULL REFERENCES "school_students"("id") ON DELETE CASCADE,
        "lesson_id" integer NOT NULL REFERENCES "lesson_plans"("id") ON DELETE CASCADE,
        "answer" text NOT NULL DEFAULT '',
        "status" varchar(20) NOT NULL DEFAULT 'pending'
          CHECK ("status" IN ('pending', 'approved', 'rejected')),
        "review_note" text NOT NULL DEFAULT '',
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "reviewed_at" timestamptz
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_homework_submissions_student_lesson" ON "homework_submissions" ("student_id", "lesson_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE "coin_transactions" (
        "id" SERIAL PRIMARY KEY,
        "student_id" integer NOT NULL REFERENCES "school_students"("id") ON DELETE CASCADE,
        "amount" integer NOT NULL,
        "reason" varchar(40) NOT NULL,
        "source_key" varchar(80),
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_coin_transactions_source" ON "coin_transactions" ("source_key") WHERE "source_key" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_coin_transactions_student" ON "coin_transactions" ("student_id", "created_at")`,
    );

    await queryRunner.query(`
      CREATE TABLE "shop_items" (
        "id" SERIAL PRIMARY KEY,
        "title" varchar(120) NOT NULL,
        "description" text NOT NULL DEFAULT '',
        "cost_coins" integer NOT NULL CHECK ("cost_coins" > 0),
        "is_active" boolean NOT NULL DEFAULT true,
        "sort_order" integer NOT NULL DEFAULT 0,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "purchases" (
        "id" SERIAL PRIMARY KEY,
        "student_id" integer NOT NULL REFERENCES "school_students"("id") ON DELETE CASCADE,
        "item_id" integer NOT NULL REFERENCES "shop_items"("id") ON DELETE RESTRICT,
        "cost_coins" integer NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_purchases_student" ON "purchases" ("student_id", "created_at")`,
    );

    await queryRunner.query(`
      INSERT INTO "shop_items" ("title", "description", "cost_coins", "sort_order") VALUES
        ('Bepul dars', 'Keyingi bir darsdan bepul qatnashish', 50, 1),
        ('Kitob sovg''asi', 'Maktab kutubxonasidan bir kitob', 80, 2),
        ('Maxsus belgi', 'Telegram kabinetingizda maxsus profil belgisi', 30, 3),
        ('Shirinlik seti', 'Sinf rahbari orqali topshiriladi', 120, 4)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "purchases"`);
    await queryRunner.query(`DROP TABLE "shop_items"`);
    await queryRunner.query(`DROP TABLE "coin_transactions"`);
    await queryRunner.query(`DROP TABLE "homework_submissions"`);
    await queryRunner.query(`DROP INDEX "UQ_school_students_access_code"`);
    await queryRunner.query(`ALTER TABLE "school_students" DROP COLUMN "password_hash"`);
    await queryRunner.query(`ALTER TABLE "school_students" DROP COLUMN "access_code"`);
  }
}
