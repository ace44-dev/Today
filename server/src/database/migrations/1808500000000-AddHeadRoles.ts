import type { MigrationInterface, QueryRunner } from 'typeorm';

const ROLES = [
  'superadmin', 'manager', 'examiner', 'teacher', 'publisher', 'student', 'author', 'warehouse', 'branch', 'tablet',
  'yurist', 'accountant', 'support_teacher', 'hr',
];
const HEAD_ROLES = ['head_manager', 'chief_accountant', 'head_teacher'];
const list = (roles: string[]) => roles.map((role) => `'${role}'`).join(', ');

/**
 * Markaziy nazoratchi rollar: bosh menejer (`head_manager`), bosh moliyachi (`chief_accountant`) va head teacher (`head_teacher`).
 * Ular filialga bog'lanmaydi: hamma filialni ko'radi va o'z sohasidagi xodimlar ustidan nazorat qiladi.
 */
export class AddHeadRoles1808500000000 implements MigrationInterface {
  name = 'AddHeadRoles1808500000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role"`);
    await q.query(`ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role" CHECK ("role" IN (${list([...ROLES, ...HEAD_ROLES])}))`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DELETE FROM "users" WHERE "role" IN (${list(HEAD_ROLES)})`);
    await q.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_role"`);
    await q.query(`ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role" CHECK ("role" IN (${list(ROLES)}))`);
  }
}
