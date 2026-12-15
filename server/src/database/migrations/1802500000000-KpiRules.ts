import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * KPI qoidalari (qaysi ishga qancha) va yangi ish turlari uchun KPI yozuvlari.
 * Natija va davomat summalari endi qoidalardan olinadi (boshlang'ich qiymatlar hozirgi bilan bir xil).
 */
export class KpiRules1802500000000 implements MigrationInterface {
  name = 'KpiRules1802500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS kpi_rules (
        key        varchar(40) PRIMARY KEY,
        role       varchar(20) NOT NULL,
        label      text NOT NULL,
        hint       text NOT NULL DEFAULT '',
        amount     integer NOT NULL DEFAULT 0 CHECK (amount >= 0),
        active     boolean NOT NULL DEFAULT true,
        sort       integer NOT NULL DEFAULT 0,
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS kpi_entries (
        id         serial PRIMARY KEY,
        user_id    integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        rule_key   varchar(40) NOT NULL,
        amount     integer NOT NULL CHECK (amount > 0),
        period     char(7) NOT NULL CHECK (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
        ref_type   varchar(20) NOT NULL,
        ref_id     integer NOT NULL,
        label      text NOT NULL DEFAULT '',
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (rule_key, ref_type, ref_id)
      )`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_kpi_entries_user_period ON kpi_entries (user_id, period)`);
    await queryRunner.query(`
      INSERT INTO kpi_rules (key, role, label, hint, amount, sort) VALUES
        ('intake_complete',    'manager', 'To‘liq to‘ldirilgan anketa', 'Anketa saqlanganda hamma kerakli maydon to‘lgan bo‘lsa, anketani qabul qilgan menejerga.', 0, 10),
        ('attendance_teacher', 'teacher', 'Davomat (o‘qituvchi olsa)', 'Dars boshlangach muddat ichida davomatni o‘qituvchi olsa.', COALESCE((SELECT teacher_kpi FROM attendance_settings WHERE id = 1), 0), 20),
        ('attendance_manager', 'manager', 'Davomat (menejer olsa)', 'O‘qituvchi muddatda olmagan davomatni menejer olsa.', COALESCE((SELECT manager_kpi FROM attendance_settings WHERE id = 1), 0), 21),
        ('result_cefr',        'teacher', 'Natija: CEFR sertifikati', 'O‘quvchi sertifikat olgani uchun o‘qituvchiga (ming so‘mga yaxlitlanadi).', 10000, 30),
        ('result_ielts',       'teacher', 'Natija: IELTS', 'O‘quvchi sertifikat olgani uchun o‘qituvchiga (ming so‘mga yaxlitlanadi).', 15000, 31),
        ('result_toefl',       'teacher', 'Natija: TOEFL', 'O‘quvchi sertifikat olgani uchun o‘qituvchiga (ming so‘mga yaxlitlanadi).', 15000, 32),
        ('result_milliy',      'teacher', 'Natija: Milliy sertifikat', 'O‘quvchi sertifikat olgani uchun o‘qituvchiga (ming so‘mga yaxlitlanadi).', 12000, 33),
        ('result_olimpiada',   'teacher', 'Natija: Olimpiada', 'O‘quvchi sertifikat olgani uchun o‘qituvchiga (ming so‘mga yaxlitlanadi).', 20000, 34),
        ('result_boshqa',      'teacher', 'Natija: boshqa', 'O‘quvchi sertifikat olgani uchun o‘qituvchiga (ming so‘mga yaxlitlanadi).', 3000, 35),
        ('paper_published',    'author',  'Nashr qilingan imtihon varag‘i', 'Varaq birinchi marta nashr qilinganda uni yaratgan muallifga.', 0, 40)
      ON CONFLICT (key) DO NOTHING`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS kpi_entries`);
    await queryRunner.query(`DROP TABLE IF EXISTS kpi_rules`);
  }
}
