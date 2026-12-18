import { MigrationInterface, QueryRunner } from 'typeorm';

/** O'quvchini filialdan filialga ko'chirish so'rovlari: yuboruvchi filial menejeri so'raydi, qabul qiluvchi tasdiqlaydi. */
export class StudentTransfers1804900000000 implements MigrationInterface {
  name = 'StudentTransfers1804900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "student_transfers" (
        "id" SERIAL PRIMARY KEY,
        "student_id" uuid NOT NULL REFERENCES "student_intakes"("id") ON DELETE CASCADE,
        "from_filial_id" integer NOT NULL REFERENCES "filials"("id"),
        "to_filial_id" integer NOT NULL REFERENCES "filials"("id"),
        "status" varchar(12) NOT NULL DEFAULT 'pending'
          CHECK ("status" IN ('pending','approved','rejected','cancelled')),
        "note" varchar(300) NOT NULL DEFAULT '',
        "decision_note" varchar(300) NOT NULL DEFAULT '',
        "requested_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "decided_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "decided_at" timestamptz,
        CHECK ("from_filial_id" <> "to_filial_id")
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_student_transfers_pending" ON "student_transfers" ("student_id") WHERE "status" = 'pending'`);
    await queryRunner.query(`CREATE INDEX "IDX_student_transfers_to" ON "student_transfers" ("to_filial_id", "status")`);
    await queryRunner.query(`CREATE INDEX "IDX_student_transfers_from" ON "student_transfers" ("from_filial_id", "status")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "student_transfers"`);
  }
}
