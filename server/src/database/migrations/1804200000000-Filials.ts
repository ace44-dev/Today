import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Ko'p filial asosi: haqiqiy filiallar Urganch va Shovot ("Asosiy filial" Urganchga qayta nomlanadi),
 * xodim bitta filialga bog'lanadi (`users.filial_id`), yurist bir nechtaga (`user_filials`).
 * Markaziy rollar (superadmin, ombor, nashriyot, savol tuzuvchi) filialsiz qoladi.
 */
export class Filials1804200000000 implements MigrationInterface {
  name = 'Filials1804200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE filials ADD COLUMN IF NOT EXISTS address varchar(200), ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true`);
    await queryRunner.query(`UPDATE filials SET name = 'Urganch' WHERE name = 'Asosiy filial'`);
    await queryRunner.query(
      `INSERT INTO filials (school_id, name)
       SELECT f.school_id, 'Shovot' FROM filials f WHERE f.name = 'Urganch'
       ON CONFLICT (school_id, name) DO NOTHING`,
    );
    await queryRunner.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS filial_id integer`);
    await queryRunner.query(
      `ALTER TABLE users ADD CONSTRAINT "FK_users_filial" FOREIGN KEY (filial_id) REFERENCES filials(id) ON DELETE RESTRICT`,
    );
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_users_filial" ON users (filial_id)`);
    await queryRunner.query(
      `UPDATE users SET filial_id = (SELECT id FROM filials WHERE name = 'Urganch' ORDER BY id LIMIT 1)
       WHERE role IN ('manager', 'examiner', 'accountant', 'teacher', 'support_teacher', 'tablet', 'branch')`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS user_filials (
         user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
         filial_id integer NOT NULL REFERENCES filials(id) ON DELETE RESTRICT,
         PRIMARY KEY (user_id, filial_id)
       )`,
    );
    await queryRunner.query(
      `INSERT INTO user_filials (user_id, filial_id)
       SELECT u.id, (SELECT id FROM filials WHERE name = 'Urganch' ORDER BY id LIMIT 1) FROM users u WHERE u.role = 'yurist'
       ON CONFLICT DO NOTHING`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS user_filials`);
    await queryRunner.query(`ALTER TABLE users DROP CONSTRAINT IF EXISTS "FK_users_filial"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_users_filial"`);
    await queryRunner.query(`ALTER TABLE users DROP COLUMN IF EXISTS filial_id`);
    await queryRunner.query(`UPDATE filials SET name = 'Asosiy filial' WHERE name = 'Urganch'`);
    await queryRunner.query(`ALTER TABLE filials DROP COLUMN IF EXISTS address, DROP COLUMN IF EXISTS is_active`);
  }
}
