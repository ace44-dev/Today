import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * O'quvchi guruhdan chiqarilganda sabab yoziladi: nega ketayotganini menejer bilib turishi uchun.
 * Sabab majburiy (kodda tekshiriladi), izoh ixtiyoriy.
 */
export class GroupDepartures1802900000000 implements MigrationInterface {
  name = 'GroupDepartures1802900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS group_departures (
        id          serial PRIMARY KEY,
        group_id    integer NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
        student_id  uuid NOT NULL REFERENCES student_intakes(id) ON DELETE CASCADE,
        reason      varchar(20) NOT NULL,
        note        varchar(300) NOT NULL DEFAULT '',
        removed_by  integer REFERENCES users(id) ON DELETE SET NULL,
        created_at  timestamptz NOT NULL DEFAULT now()
      )`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_group_departures_created" ON group_departures (created_at DESC)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_group_departures_student" ON group_departures (student_id)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS group_departures`);
  }
}
