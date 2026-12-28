import { MigrationInterface, QueryRunner } from 'typeorm';

/** 2+6: tizimgacha hisob-kitob qilingan davrlar (import qilingan o'quvchilarning o'tgan oylari) qarz bo'lib chiqmasin. */
export class ProjectSettled1814200000000 implements MigrationInterface {
  name = 'ProjectSettled1814200000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE project_students ADD COLUMN IF NOT EXISTS settled_before date`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE project_students DROP COLUMN IF EXISTS settled_before`);
  }
}
