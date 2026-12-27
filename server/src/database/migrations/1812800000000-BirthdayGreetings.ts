import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Xodimlarga tug'ilgan kun tabrigi: sozlama (shablon, soat) va yuborilganlar jurnali (yiliga bir marta). */
export class BirthdayGreetings1812800000000 implements MigrationInterface {
  name = 'BirthdayGreetings1812800000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS hr_birthday_settings (
        id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
        enabled boolean NOT NULL DEFAULT true,
        template text NOT NULL,
        send_hour integer NOT NULL DEFAULT 9 CHECK (send_hour BETWEEN 0 AND 23),
        notify_hr boolean NOT NULL DEFAULT true,
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(
      `INSERT INTO hr_birthday_settings (id, template) VALUES (1, $1) ON CONFLICT (id) DO NOTHING`,
      ['Hurmatli {ism}! 🎉 Today Ta’lim jamoasi sizni tug‘ilgan kuningiz bilan tabriklaydi. Sizga sog‘lik, baxt va işlaringizda omad tilaymiz!'],
    );
    await q.query(`
      CREATE TABLE IF NOT EXISTS hr_birthday_log (
        employee_id integer NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        year integer NOT NULL,
        sent_at timestamptz NOT NULL DEFAULT now(),
        channels text[] NOT NULL DEFAULT '{}',
        PRIMARY KEY (employee_id, year)
      )`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS hr_birthday_log`);
    await q.query(`DROP TABLE IF EXISTS hr_birthday_settings`);
  }
}
