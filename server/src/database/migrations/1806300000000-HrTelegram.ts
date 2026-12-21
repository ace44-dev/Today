import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Xodimni Telegram akkauntiga bog'lash (HR bot orqali, telefon raqami bo'yicha). */
export class HrTelegram1806300000000 implements MigrationInterface {
  name = 'HrTelegram1806300000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE employees ADD COLUMN telegram_user_id varchar(32)`);
    await q.query(`CREATE UNIQUE INDEX employees_telegram_user_uq ON employees (telegram_user_id) WHERE telegram_user_id IS NOT NULL`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX IF EXISTS employees_telegram_user_uq`);
    await q.query(`ALTER TABLE employees DROP COLUMN IF EXISTS telegram_user_id`);
  }
}
