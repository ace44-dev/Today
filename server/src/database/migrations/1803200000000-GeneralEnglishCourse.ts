import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Anketadagi ingliz tili darajalari (Beginner, Elementary...) bitta "General English" kursiga birlashtirildi:
 * daraja testdan keyin aniqlanadi. Eski anketalardagi nomlar yangisiga almashtiriladi (takrorsiz, tartibi saqlanadi),
 * aks holda ularni tahrirlashda "kurs noto'g'ri" xatosi chiqardi.
 */
const OLD_NAMES = ['Grammar (foundation)', 'Beginner', 'Elementary', 'Pre-intermediate', 'Grammar Lab (B1-B2)', 'Pre CEFR/IELTS'];

export class GeneralEnglishCourse1803200000000 implements MigrationInterface {
  name = 'GeneralEnglishCourse1803200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE student_intakes SET courses = ARRAY(
         SELECT name FROM (
           SELECT CASE WHEN c = ANY($1::text[]) THEN 'General English' ELSE c END AS name, min(o) AS pos
           FROM unnest(courses) WITH ORDINALITY AS t(c, o) GROUP BY 1
         ) merged ORDER BY pos)
       WHERE courses && $1::text[]`,
      [OLD_NAMES],
    );
  }

  public async down(): Promise<void> {
    // Eski daraja nomlarini qaytarib bo'lmaydi (qaysi biri tanlangani saqlanmagan).
  }
}
