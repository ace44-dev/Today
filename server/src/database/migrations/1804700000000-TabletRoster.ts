import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Planshetlar ro'yxati: endi 1–5 raqam bilan cheklanmaydi. Har planshetning nomi va turi bor:
 * `qabul` (abituriyent testi, har filialda) yoki `imtihon` (guruh imtihoni, faqat imtihon o'tadigan filialda).
 */
export class TabletRoster1804700000000 implements MigrationInterface {
  name = 'TabletRoster1804700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE exam_tablets DROP CONSTRAINT IF EXISTS exam_tablets_id_check`);
    await queryRunner.query(`ALTER TABLE exam_tablets ALTER COLUMN id TYPE integer`);
    await queryRunner.query(`CREATE SEQUENCE IF NOT EXISTS exam_tablets_id_seq OWNED BY exam_tablets.id`);
    await queryRunner.query(`SELECT setval('exam_tablets_id_seq', GREATEST((SELECT COALESCE(MAX(id), 0) FROM exam_tablets), 1))`);
    await queryRunner.query(`ALTER TABLE exam_tablets ALTER COLUMN id SET DEFAULT nextval('exam_tablets_id_seq')`);
    await queryRunner.query(`ALTER TABLE exam_tablets ADD COLUMN IF NOT EXISTS name varchar(60)`);
    await queryRunner.query(`UPDATE exam_tablets SET name = 'Planşet ' || id WHERE name IS NULL`);
    await queryRunner.query(`ALTER TABLE exam_tablets ALTER COLUMN name SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE exam_tablets ADD COLUMN IF NOT EXISTS kind varchar(10) NOT NULL DEFAULT 'qabul'`);
    await queryRunner.query(`ALTER TABLE exam_tablets ADD CONSTRAINT exam_tablets_kind_check CHECK (kind IN ('qabul', 'imtihon'))`);
    await queryRunner.query(`ALTER TABLE filials ADD COLUMN IF NOT EXISTS hosts_exams boolean NOT NULL DEFAULT false`);
    // Guruh imtihonlari hozircha faqat birinchi (Urganch) filialda o'tadi.
    await queryRunner.query(`UPDATE filials SET hosts_exams = true WHERE id = (SELECT MIN(id) FROM filials)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE filials DROP COLUMN IF EXISTS hosts_exams`);
    await queryRunner.query(`ALTER TABLE exam_tablets DROP CONSTRAINT IF EXISTS exam_tablets_kind_check`);
    await queryRunner.query(`ALTER TABLE exam_tablets DROP COLUMN IF EXISTS kind`);
    await queryRunner.query(`ALTER TABLE exam_tablets DROP COLUMN IF EXISTS name`);
    await queryRunner.query(`ALTER TABLE exam_tablets ALTER COLUMN id DROP DEFAULT`);
  }
}
