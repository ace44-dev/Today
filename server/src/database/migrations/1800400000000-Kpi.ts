import type { MigrationInterface, QueryRunner } from 'typeorm';

/** KPI: rol bo'yicha ball sozlamalari (yaxshi/o'rtacha/yomon) va xodimlarning oylik baholari. */
export class Kpi1800400000000 implements MigrationInterface {
  name = 'Kpi1800400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "kpi_role_settings" (
        "role" varchar(20) PRIMARY KEY,
        "good_points" integer NOT NULL DEFAULT 100 CHECK ("good_points" >= 0),
        "average_points" integer NOT NULL DEFAULT 60 CHECK ("average_points" >= 0),
        "bad_points" integer NOT NULL DEFAULT 20 CHECK ("bad_points" >= 0),
        "duties" text NOT NULL DEFAULT '',
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );
      INSERT INTO "kpi_role_settings" ("role") VALUES
        ('superadmin'), ('manager'), ('examiner'), ('teacher'), ('author'),
        ('warehouse'), ('branch'), ('yurist'), ('accountant')
      ON CONFLICT DO NOTHING;

      CREATE TABLE IF NOT EXISTS "kpi_ratings" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "period" char(7) NOT NULL CHECK ("period" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
        "rating" varchar(10) NOT NULL CHECK ("rating" IN ('good', 'average', 'bad')),
        "points" integer NOT NULL CHECK ("points" >= 0),
        "note" text NOT NULL DEFAULT '',
        "rated_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        UNIQUE ("user_id", "period")
      );
      CREATE INDEX IF NOT EXISTS "idx_kpi_ratings_period" ON "kpi_ratings" ("period");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "kpi_ratings"; DROP TABLE IF EXISTS "kpi_role_settings";`);
  }
}
