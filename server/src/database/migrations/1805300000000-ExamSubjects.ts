import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Imtihon fanlari ro'yxati kodda emas, bazada: superadmin yoki savol tuzuvchi yangi fan qo'sha oladi.
 * `kind` fan qaysi formatlarda o'tishini belgilaydi: school (test), humanities (test + yozma), language (4 skill).
 */
const SEED: [string, string, string, number][] = [
  ['Matematika', 'matematika', 'school', 10],
  ['Kimyo', 'kimyo', 'school', 20],
  ['Biologiya', 'biologiya', 'school', 30],
  ['Tarix', 'tarix', 'school', 40],
  ['Huquq', 'huquq', 'school', 50],
  ['Ona tili va adabiyoti', 'ona-tili', 'humanities', 60],
  ['Rus tili va adabiyoti', 'rus-tili', 'humanities', 70],
  ['Ingliz tili', 'ingliz-tili', 'language', 80],
  ['IELTS', 'ielts', 'language', 90],
  ['Turk tili', 'turk-tili', 'language', 100],
  ['Koreys tili', 'koreys-tili', 'language', 110],
  ['Nemis tili', 'nemis-tili', 'language', 120],
  ['Rus tili (razgovor)', 'rus-tili-razgovor', 'any', 130],
];

export class ExamSubjects1805300000000 implements MigrationInterface {
  name = 'ExamSubjects1805300000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS exam_subjects (
        id serial PRIMARY KEY,
        name varchar(100) NOT NULL UNIQUE,
        slug varchar(100) NOT NULL UNIQUE,
        kind varchar(20) NOT NULL CHECK (kind IN ('school', 'humanities', 'language', 'any')),
        sort integer NOT NULL DEFAULT 0,
        is_active boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    for (const [name, slug, kind, sort] of SEED) {
      await q.query(`INSERT INTO exam_subjects (name, slug, kind, sort) VALUES ($1, $2, $3, $4) ON CONFLICT (name) DO NOTHING`, [name, slug, kind, sort]);
    }
    // Koreys va Nemis tili kurslari endi o'z imtihon fanlariga ega.
    await q.query(`UPDATE course_catalog SET exam_subjects = ARRAY['Koreys tili'] WHERE name = 'Koreys tili' AND exam_subjects = '{}'`);
    await q.query(`UPDATE course_catalog SET exam_subjects = ARRAY['Nemis tili'] WHERE name = 'Nemis tili' AND exam_subjects = '{}'`);
    // Kids kurslari va Rus tili (razgovor) ham qabul imtihoniga ulanadi.
    for (const [course, subject] of [['Kids: Ingliz tili', 'Ingliz tili'], ['Kids: Matematika', 'Matematika'], ['Kids: Rus tili', 'Rus tili va adabiyoti'], ['Kids: Koreys tili', 'Koreys tili'], ['Rus tili (razgovor)', 'Rus tili (razgovor)']]) {
      await q.query(`UPDATE course_catalog SET exam_subjects = ARRAY[$2]::text[] WHERE name = $1 AND exam_subjects = '{}'`, [course, subject]);
    }
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS exam_subjects`);
  }
}
