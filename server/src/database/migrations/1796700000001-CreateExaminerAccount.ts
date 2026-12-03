import * as bcrypt from 'bcryptjs';
import type { MigrationInterface, QueryRunner } from 'typeorm';

const DEFAULT_EXAMINER_EMAIL = 'imtihonchi@gmail.com';
const LOCAL_EXAMINER_PASSWORD = 'Imtihon2026!';

export class CreateExaminerAccount1796700000001 implements MigrationInterface {
  name = 'CreateExaminerAccount1796700000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const email = (process.env.EXAMINER_EMAIL || DEFAULT_EXAMINER_EMAIL).trim().toLowerCase();
    const password = process.env.EXAMINER_PASSWORD
      || (process.env.NODE_ENV === 'production' ? '' : LOCAL_EXAMINER_PASSWORD);
    if (!password) return;

    const passwordHash = await bcrypt.hash(password, 12);
    await queryRunner.query(
      `INSERT INTO "users" ("full_name", "email", "password_hash", "role")
       VALUES ($1, $2, $3, 'examiner')
       ON CONFLICT ("email") DO NOTHING`,
      ['Imtihonchi', email, passwordHash],
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const email = (process.env.EXAMINER_EMAIL || DEFAULT_EXAMINER_EMAIL).trim().toLowerCase();
    await queryRunner.query(
      `DELETE FROM "users" WHERE "email" = $1 AND "role" = 'examiner'`,
      [email],
    );
  }
}
