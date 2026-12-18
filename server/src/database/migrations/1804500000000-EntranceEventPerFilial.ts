import { MigrationInterface, QueryRunner } from 'typeorm';

/** Qabul imtihoni (bir varaq, bir kun) endi har filialda alohida: ikkala filialda bir varaq bir kunda o'tishi mumkin. */
export class EntranceEventPerFilial1804500000000 implements MigrationInterface {
  name = 'EntranceEventPerFilial1804500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_exam_events_entrance_paper_date"`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_exam_events_entrance_paper_date_filial" ON exam_events (paper_id, exam_date, filial_id) WHERE entrance AND paper_id IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_exam_events_entrance_paper_date_filial"`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_exam_events_entrance_paper_date" ON exam_events (paper_id, exam_date) WHERE entrance AND paper_id IS NOT NULL`,
    );
  }
}
