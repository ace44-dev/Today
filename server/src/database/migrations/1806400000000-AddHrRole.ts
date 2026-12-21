import type { MigrationInterface, QueryRunner } from 'typeorm';

const ROLES = [
  'superadmin', 'manager', 'examiner', 'teacher', 'publisher', 'student', 'author', 'warehouse', 'branch', 'tablet',
  'yurist', 'accountant', 'support_teacher',
];
const list = (roles: string[]) => roles.map((role) => `'${role}'`).join(', ');

/** `hr` — kadrlar bo'limi xodimi: xodimlar kartasi, davomat va smenalar (alohida `hr.` paneli). Markaziy rol: hamma filialni ko'radi. */
export class AddHrRole1806400000000 implements MigrationInterface {
  name = 'AddHrRole1806400000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role"`);
    await q.query(`ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role" CHECK ("role" IN (${list([...ROLES, 'hr'])}))`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DELETE FROM "users" WHERE "role" = 'hr'`);
    await q.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role"`);
    await q.query(`ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role" CHECK ("role" IN (${list(ROLES)}))`);
  }
}
