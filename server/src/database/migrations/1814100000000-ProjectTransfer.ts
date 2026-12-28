import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Markazda oddiy kursda o'qib yurgan o'quvchini 2+6 (yoki boshqa davlat loyihasi)ga o'tkazish.
 * Loyiha o'quvchisi o'sha o'quvchi va guruhiga ulanadi; guruh a'zoligida `project_from` — o'tgan kun:
 * shu oygacha (shu oy ham) oddiy kurs hisoblanadi, keyingi oylarni loyiha hisoblaydi. O'quvchi o'z guruhida o'qiyveradi.
 * `project_to` — loyihadan chiqib oddiy kursda davom etgan kun: shu oydan oddiy kurs yana hisoblanadi.
 */
export class ProjectTransfer1814100000000 implements MigrationInterface {
  name = 'ProjectTransfer1814100000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE project_students ADD COLUMN IF NOT EXISTS student_id uuid REFERENCES student_intakes(id) ON DELETE SET NULL`);
    await q.query(`ALTER TABLE project_students ADD COLUMN IF NOT EXISTS group_id int REFERENCES groups(id) ON DELETE SET NULL`);
    await q.query(`CREATE UNIQUE INDEX IF NOT EXISTS project_students_member_uq ON project_students (student_id, group_id) WHERE student_id IS NOT NULL AND status <> 'left'`);
    await q.query(`ALTER TABLE group_members ADD COLUMN IF NOT EXISTS project_from date`);
    await q.query(`ALTER TABLE group_members ADD COLUMN IF NOT EXISTS project_to date`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE group_members DROP COLUMN IF EXISTS project_to`);
    await q.query(`ALTER TABLE group_members DROP COLUMN IF EXISTS project_from`);
    await q.query(`DROP INDEX IF EXISTS project_students_member_uq`);
    await q.query(`ALTER TABLE project_students DROP COLUMN IF EXISTS group_id`);
    await q.query(`ALTER TABLE project_students DROP COLUMN IF EXISTS student_id`);
  }
}
