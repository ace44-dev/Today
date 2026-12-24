import type { MigrationInterface, QueryRunner } from 'typeorm';

/** O'quvchi ketish sabablari endi tahrirlanadigan ro'yxat; bir o'quvchi uchun bir nechta sabab tanlanadi. */
export class DepartureReasons1810500000000 implements MigrationInterface {
  name = 'DepartureReasons1810500000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS departure_reasons (
        key varchar(40) PRIMARY KEY,
        label varchar(120) NOT NULL,
        sort integer NOT NULL DEFAULT 100,
        is_active boolean NOT NULL DEFAULT true,
        created_by integer REFERENCES users(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS departure_reasons_label_uq ON departure_reasons (lower(label))`);
    await queryRunner.query(`
      INSERT INTO departure_reasons (key, label, sort) VALUES
        ('price', 'Narx qimmat', 10), ('schedule', 'Vaqt mos kelmadi', 20), ('other_center', 'Boşqa markazga ketdi', 30),
        ('finished', 'Maqsadiga erişdi', 40), ('no_interest', 'Qiziqişi yöqoldi', 50), ('moved_group', 'Boşqa guruhga ötadi', 60),
        ('other', 'Boşqa sabab', 1000)
      ON CONFLICT (key) DO NOTHING
    `);
    await queryRunner.query(`ALTER TABLE group_departures ADD COLUMN IF NOT EXISTS reasons varchar(40)[] NOT NULL DEFAULT '{}'`);
    await queryRunner.query(`UPDATE group_departures SET reasons = ARRAY[reason] WHERE cardinality(reasons) = 0 AND reason IS NOT NULL`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE group_departures DROP COLUMN IF EXISTS reasons`);
    await queryRunner.query(`DROP TABLE IF EXISTS departure_reasons`);
  }
}
