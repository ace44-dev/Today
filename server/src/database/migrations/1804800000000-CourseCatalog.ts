import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kurslar katalogi bazaga ko'chdi: superadmin qabul anketasida tanlanadigan kurslarni qo'shadi, faolsizlantiradi va o'chiradi.
 * Narx `course_prices` jadvalida kurs nomi bilan qoladi. Boshlang'ich ro'yxat avvalgi (koddagi) ro'yxat bilan bir xil.
 */
export class CourseCatalog1804800000000 implements MigrationInterface {
  name = 'CourseCatalog1804800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS course_catalog (
        id serial PRIMARY KEY,
        name varchar(150) NOT NULL,
        group_key varchar(20) NOT NULL DEFAULT 'other',
        duration varchar(40) NOT NULL DEFAULT '',
        exam_subjects text[] NOT NULL DEFAULT '{}',
        skills_exam boolean NOT NULL DEFAULT false,
        sort integer NOT NULL DEFAULT 0,
        is_active boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT course_catalog_group_check CHECK (group_key IN ('english', 'sat', 'languages', 'school', 'kids', 'president', 'other'))
      )`);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_course_catalog_name" ON course_catalog (lower(name))`);
    await queryRunner.query(`
      INSERT INTO course_catalog (name, group_key, duration, exam_subjects, skills_exam, sort) VALUES
      ('General English', 'english', '', ARRAY['Ingliz tili']::text[], false, 10),
      ('IELTS', 'english', '5 oy', ARRAY['IELTS']::text[], true, 20),
      ('CEFR', 'english', '4 oy', ARRAY['Ingliz tili']::text[], true, 30),
      ('Speaking (for businessmen)', 'english', '3 oy', ARRAY['Ingliz tili']::text[], false, 40),
      ('SAT English', 'sat', '6–9 oy', ARRAY['Ingliz tili']::text[], false, 50),
      ('SAT Math', 'sat', '6–9 oy', ARRAY['Matematika']::text[], false, 60),
      ('Turk tili', 'languages', '3 oy', ARRAY['Turk tili']::text[], false, 70),
      ('Koreys tili', 'languages', '4–6 oy', '{}'::text[], false, 80),
      ('Nemis tili', 'languages', '4–6 oy', '{}'::text[], false, 90),
      ('Rus tili (razgovor)', 'languages', '3 oy', '{}'::text[], false, 100),
      ('Ona tili va adabiyot', 'school', '', ARRAY['Ona tili va adabiyoti']::text[], false, 110),
      ('Matematika', 'school', '', ARRAY['Matematika']::text[], false, 120),
      ('Biologiya', 'school', '', ARRAY['Biologiya']::text[], false, 130),
      ('Kimyo', 'school', '', ARRAY['Kimyo']::text[], false, 140),
      ('Tarix', 'school', '', ARRAY['Tarix']::text[], false, 150),
      ('Huquq', 'school', '', ARRAY['Huquq']::text[], false, 160),
      ('Rus tili', 'school', '', ARRAY['Rus tili va adabiyoti']::text[], false, 170),
      ('Kids: Ingliz tili', 'kids', '9 oy', '{}'::text[], false, 180),
      ('Kids: Matematika', 'kids', '9 oy', '{}'::text[], false, 190),
      ('Kids: Rus tili', 'kids', '9 oy', '{}'::text[], false, 200),
      ('Kids: Koreys tili', 'kids', '9 oy', '{}'::text[], false, 210),
      ('Prezident maktabi: Matematika (PM)', 'president', '5 oy', ARRAY['Matematika']::text[], false, 220)
      ON CONFLICT DO NOTHING`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS course_catalog`);
  }
}
