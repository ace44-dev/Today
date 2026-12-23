import { MigrationInterface, QueryRunner } from 'typeorm';

/** Xodimning o'zi Mini App'da yuklagan eski namuna rasmlari hisobdan chiqariladi: namunani faqat HR yuklaydi. */
export class HrFaceLegacyRefs1809200000000 implements MigrationInterface {
  name = 'HrFaceLegacyRefs1809200000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`UPDATE employees SET photo_ref = NULL WHERE photo_ref IS NOT NULL AND face_embeddings IS NULL`);
  }

  async down(): Promise<void> {
    // Eski rasm bog'lanishini qaytarib bo'lmaydi (fayllar selfi papkasida qoladi).
  }
}
