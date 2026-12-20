import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Qabul daraja testida har fan va har bosqich uchun testga nechta savol tushishi.
 * Yozuv bo'lmasa 15 ta. Muallif xohlagancha belgilaydi (1 dan 200 gacha).
 */
export class ExamLevelSizes1806000000000 implements MigrationInterface {
  name = 'ExamLevelSizes1806000000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS exam_level_sizes (
        subject text NOT NULL,
        level smallint NOT NULL CHECK (level BETWEEN 1 AND 3),
        size smallint NOT NULL CHECK (size BETWEEN 1 AND 200),
        PRIMARY KEY (subject, level)
      )`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS exam_level_sizes`);
  }
}
