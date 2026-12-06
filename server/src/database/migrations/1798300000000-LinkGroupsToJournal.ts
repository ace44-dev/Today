import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Menejerning guruhi (`groups`) o'qituvchi jurnalidagi guruh (`school_groups`) bilan bog'lanadi.
 * Bir o'quvchi bir nechta guruhda (turli fanlar) bo'lishi mumkin: yagonalik (guruh, o'quvchi) bo'yicha.
 */
export class LinkGroupsToJournal1798300000000 implements MigrationInterface {
  name = 'LinkGroupsToJournal1798300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "school_groups" ADD "admin_group_id" integer UNIQUE REFERENCES "groups"("id") ON DELETE SET NULL`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_school_students_intake"`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_school_students_group_intake" ON "school_students" ("group_id", "intake_id") WHERE "intake_id" IS NOT NULL`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_school_students_intake_ref" ON "school_students" ("intake_id")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_school_students_intake_ref"`);
    await queryRunner.query(`DROP INDEX "IDX_school_students_group_intake"`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_school_students_intake" ON "school_students" ("intake_id") WHERE "intake_id" IS NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "school_groups" DROP COLUMN "admin_group_id"`);
  }
}
