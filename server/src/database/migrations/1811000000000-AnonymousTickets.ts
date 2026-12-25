import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Anonim murojaat: muallifni faqat superadmin ko'radi (Rahbariyat, HR va Yurist bo'limlarida). */
export class AnonymousTickets1811000000000 implements MigrationInterface {
  name = 'AnonymousTickets1811000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE staff_tickets ADD COLUMN IF NOT EXISTS is_anonymous boolean NOT NULL DEFAULT false`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE staff_tickets DROP COLUMN IF EXISTS is_anonymous`);
  }
}
