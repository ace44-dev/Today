import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Maktab fanlarida kurs turi (Oddiy kurs / Milliy sertifikat) anketadan olib tashlandi: tur guruhga qo'yishda hal bo'ladi.
 * Eski anketalardagi "Matematika — Oddiy kurs" va "Matematika — Milliy sertifikat" ikkalasi "Matematika" ga o'tadi
 * (takrorsiz, tartibi saqlanadi), aks holda ularni tahrirlashda "kurs noto'g'ri" xatosi chiqardi.
 */
const OLD_NAME = '^(Ona tili va adabiyot|Matematika|Biologiya|Kimyo|Tarix|Huquq|Rus tili) — (Oddiy kurs|Milliy sertifikat)$';

export class SchoolCourseNoType1803300000000 implements MigrationInterface {
  name = 'SchoolCourseNoType1803300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE student_intakes SET courses = ARRAY(
         SELECT name FROM (
           SELECT regexp_replace(c, ' — (Oddiy kurs|Milliy sertifikat)$', '') AS name, min(o) AS pos
           FROM unnest(courses) WITH ORDINALITY AS t(c, o)
           GROUP BY 1
         ) merged ORDER BY pos)
       WHERE EXISTS (SELECT 1 FROM unnest(courses) AS c WHERE c ~ $1)`,
      [OLD_NAME],
    );
  }

  public async down(): Promise<void> {
    // Eski nomlarni qaytarib bo'lmaydi (qaysi tur tanlangani saqlanmagan).
  }
}
