import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kitob bo'limi filialni matn nomi bilan emas, barqaror kalit (`book_key`) bilan taniydi:
 * filial nomi o'zgarsa ham ombor qoldig'i, yuborma va to'lovlar yo'qolmaydi.
 * Mavjud kalitlar o'zgarmaydi: Urganch uchun `urganch-filiali` (kitob yozuvlaridagi qiymat).
 */
export class FilialBookKey1804600000000 implements MigrationInterface {
  name = 'FilialBookKey1804600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE filials ADD COLUMN IF NOT EXISTS book_key varchar(80)`);
    await queryRunner.query(
      `UPDATE filials SET book_key = COALESCE(NULLIF(trim(both '-' from regexp_replace(lower(name || ' filiali'), '[^[:alnum:]]+', '-', 'g')), ''), 'filial-' || id)
       WHERE book_key IS NULL`,
    );
    await queryRunner.query(`ALTER TABLE filials ALTER COLUMN book_key SET NOT NULL`);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_filials_book_key" ON filials (book_key)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_filials_book_key"`);
    await queryRunner.query(`ALTER TABLE filials DROP COLUMN IF EXISTS book_key`);
  }
}
