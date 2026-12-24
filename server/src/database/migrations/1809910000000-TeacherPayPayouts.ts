import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * O'qituvchi va support oyligi to'langani: oy bo'yicha bitta yozuv (kim, qancha, qachon, kim belgiladi).
 * Summa belgilangan paytdagi hisobdan olinadi; keyin hisob o'zgarsa, ekranda farq ko'rinadi.
 */
export class TeacherPayPayouts1809910000000 implements MigrationInterface {
  name = 'TeacherPayPayouts1809910000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS teacher_pay_payouts (
        id serial PRIMARY KEY,
        period char(7) NOT NULL,
        user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        kind varchar(16) NOT NULL CHECK (kind IN ('teacher', 'support')),
        amount numeric(14, 2) NOT NULL CHECK (amount >= 0),
        paid_at timestamptz NOT NULL DEFAULT now(),
        paid_by int REFERENCES users(id) ON DELETE SET NULL,
        UNIQUE (period, user_id, kind)
      )`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS teacher_pay_payouts`);
  }
}
