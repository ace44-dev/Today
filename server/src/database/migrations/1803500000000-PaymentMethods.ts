import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * To'lov usullari ro'yxati: oldin faqat 3 ta qat'iy qiymat (CHECK) edi, endi yangi usul qo'shish mumkin
 * (masalan "Click", "Payme", "Terminal"). O'chirilmaydi, faqat yashiriladi (`active`), shunda eski to'lovlar buzilmaydi.
 * Kalit `payments.method` da saqlanadi; yangi usullar uchun `m1`, `m2`... avtomatik beriladi.
 */
export class PaymentMethods1803500000000 implements MigrationInterface {
  name = 'PaymentMethods1803500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS payment_methods (
        key        varchar(20) PRIMARY KEY,
        label      varchar(40) NOT NULL,
        active     boolean NOT NULL DEFAULT true,
        sort       integer NOT NULL DEFAULT 0,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await queryRunner.query(`CREATE SEQUENCE IF NOT EXISTS payment_method_key_seq`);
    await queryRunner.query(`
      INSERT INTO payment_methods (key, label, sort) VALUES ('cash', 'Naqd', 1), ('card', 'Karta', 2), ('transfer', 'O‘tkazma', 3)
      ON CONFLICT (key) DO NOTHING`);
    await queryRunner.query(`ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_method_check`);
    await queryRunner.query(`ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_method_fkey`);
    await queryRunner.query(`ALTER TABLE payments ADD CONSTRAINT payments_method_fkey FOREIGN KEY (method) REFERENCES payment_methods(key) ON UPDATE CASCADE`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_method_fkey`);
    await queryRunner.query(`UPDATE payments SET method = 'cash' WHERE method NOT IN ('cash', 'card', 'transfer')`);
    await queryRunner.query(`ALTER TABLE payments ADD CONSTRAINT payments_method_check CHECK (method IN ('cash', 'card', 'transfer'))`);
    await queryRunner.query(`DROP TABLE IF EXISTS payment_methods`);
    await queryRunner.query(`DROP SEQUENCE IF EXISTS payment_method_key_seq`);
  }
}
