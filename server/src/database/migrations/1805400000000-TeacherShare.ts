import type { MigrationInterface, QueryRunner } from 'typeorm';

/** O'qituvchi oyligi o'quvchi to'lovidan foiz: har guruh a'zoligida foiz saqlanadi (boshlang'ich 40). */
export class TeacherShare1805400000000 implements MigrationInterface {
  name = 'TeacherShare1805400000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE group_members ADD COLUMN IF NOT EXISTS teacher_share_pct numeric(5,2) NOT NULL DEFAULT 40`);
    await q.query(`ALTER TABLE group_members DROP CONSTRAINT IF EXISTS group_members_teacher_share_pct_check`);
    await q.query(`ALTER TABLE group_members ADD CONSTRAINT group_members_teacher_share_pct_check CHECK (teacher_share_pct >= 0 AND teacher_share_pct <= 100)`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE group_members DROP CONSTRAINT IF EXISTS group_members_teacher_share_pct_check`);
    await q.query(`ALTER TABLE group_members DROP COLUMN IF EXISTS teacher_share_pct`);
  }
}
