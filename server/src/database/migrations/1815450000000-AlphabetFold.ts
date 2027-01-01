import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `tt_fold(text)`: eski va yangi o'zbek yozuvini qidiruvda bir xil qiladi
 * (sh=ş, ch=ç, o'=ö, g'=ğ; tutuq belgilari tashlanadi; kichik harf).
 * Qoidasi server/src/common/alphabet-fold.ts bilan bir xil bo'lishi shart.
 * Ma'lumotlarga tegilmaydi, faqat funksiya qo'shiladi.
 */
export class AlphabetFold1815450000000 implements MigrationInterface {
  name = 'AlphabetFold1815450000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE OR REPLACE FUNCTION tt_fold(t text) RETURNS text
      LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $fn$
        SELECT lower(
          replace(replace(replace(replace(
            translate(regexp_replace(t, '[''‘’ʻʼ\`´]', '', 'g'), 'ÖöĞğÜüıİ', 'OoGgUuii'),
            'ş', 'sh'), 'Ş', 'sh'), 'ç', 'ch'), 'Ç', 'ch'))
      $fn$
    `);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP FUNCTION IF EXISTS tt_fold(text)`);
  }
}
