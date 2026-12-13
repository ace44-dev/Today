import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Qabul testi 3 bosqich × 15 savolga o'tdi. Matematika va Ingliz tili banki
 * (1800000000000) 4 daraja × 10 edi: 4-daraja savollari 3-bosqichga qo'shiladi,
 * 1- va 2-bosqichga 5 tadan yangi savol yoziladi — har bosqichda kamida 15 ta.
 */
type Row = [level: number, topic: string, prompt: string, options: [string, string, string, string], correct: number];

const MATH_EXTRA: Row[] = [
  [1, 'Arifmetika', '7 × 6 = ?', ['42', '36', '48', '45'], 0],
  [1, 'Kasrlar', '1/2 + 1/4 = ?', ['2/6', '3/4', '1/6', '2/4'], 1],
  [1, 'Arifmetika', '100 − 37 = ?', ['73', '67', '63', '57'], 2],
  [1, 'Masala', '1 kg olma 12 000 so‘m. 3 kg olma necha so‘m turadi?', ['24 000', '15 000', '32 000', '36 000'], 3],
  [1, 'Sonlar nazariyasi', 'Qaysi son juft?', ['48', '27', '35', '51'], 0],
  [2, 'Tenglama', '3x − 4 = 11 bo‘lsa, x nechaga teng?', ['4', '5', '6', '3'], 1],
  [2, 'O‘nli kasrlar', '0,2 × 0,3 = ?', ['0,6', '0,5', '0,06', '0,056'], 2],
  [2, 'Geometriya', 'To‘g‘ri to‘rtburchakning perimetri 30, eni 5. Bo‘yi nechaga teng?', ['15', '20', '25', '10'], 3],
  [2, 'Darajalar', '2⁵ = ?', ['32', '10', '16', '25'], 0],
  [2, 'Foiz', '40 ning 30 foizi nechaga teng?', ['10', '12', '14', '120'], 1],
];

const ENGLISH_EXTRA: Row[] = [
  [1, 'Grammar', 'They ___ at school now.', ['is', 'am', 'are', 'be'], 2],
  [1, 'Grammar', 'This is ___ apple.', ['a', 'an', 'two', 'some'], 1],
  [1, 'Vocabulary', 'What colour is the sky on a sunny day?', ['green', 'black', 'blue', 'brown'], 2],
  [1, 'Grammar', 'She ___ TV every evening.', ['watch', 'watching', 'watchs', 'watches'], 3],
  [1, 'Vocabulary', 'Which word is a day of the week?', ['Monday', 'March', 'morning', 'summer'], 0],
  [2, 'Grammar', 'I have ___ finished my homework.', ['yet', 'already', 'ago', 'tomorrow'], 1],
  [2, 'Grammar', 'We ___ TV when the phone rang.', ['watched', 'watch', 'were watching', 'are watching'], 2],
  [2, 'Grammar', 'This bag is ___ expensive than that one.', ['most', 'much', 'the more', 'more'], 3],
  [2, 'Grammar', 'He asked me where I ___.', ['lived', 'live', 'am living', 'will live'], 0],
  [2, 'Vocabulary', 'Which word is the opposite of "difficult"?', ['hard', 'easy', 'heavy', 'slow'], 1],
];

export class EntranceThreeStages1801400000000 implements MigrationInterface {
  name = 'EntranceThreeStages1801400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [subject, rows] of [['Matematika', MATH_EXTRA], ['Ingliz tili', ENGLISH_EXTRA]] as const) {
      // Faqat 1800000000000 migratsiyasi yozgan 4-daraja savollari (variantli) ko'chiriladi.
      await queryRunner.query(
        `UPDATE "exam_questions" SET "level" = 3, "topic" = "topic"
         WHERE "subject" = $1 AND "level" = 4 AND "options" IS NOT NULL AND "position" >= 1000`,
        [subject],
      );
      let position = 1100;
      for (const [level, topic, prompt, options, correct] of rows) {
        await queryRunner.query(
          `INSERT INTO "exam_questions" ("subject", "level", "position", "prompt", "answer", "options", "correct_index", "topic", "is_active")
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true)`,
          [subject, level, position, prompt, options[correct], JSON.stringify(options), correct, topic],
        );
        position += 1;
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const [subject, rows] of [['Matematika', MATH_EXTRA], ['Ingliz tili', ENGLISH_EXTRA]] as const) {
      await queryRunner.query(`DELETE FROM "exam_questions" WHERE "subject" = $1 AND "prompt" = ANY($2::text[])`, [
        subject,
        rows.map((row) => row[2]),
      ]);
      // 3-bosqichga ko'chirilgan 4-daraja savollari (30–39 pozitsiyalar) qaytariladi.
      await queryRunner.query(
        `UPDATE "exam_questions" SET "level" = 4
         WHERE "subject" = $1 AND "level" = 3 AND "options" IS NOT NULL AND "position" BETWEEN 1030 AND 1039`,
        [subject],
      );
    }
  }
}
