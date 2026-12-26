import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sifat bo'limini soddalashtirish (egasi qarori 26.12):
 * - o'quvchi guruh moliyachisini ham oyiga bir marta baholaydi (`accountant`), standart 2 savol;
 * - javob faqat "Ha" / "Yo'q": "Ha, 2+ marta" chegarasi olib tashlanadi;
 * - support jadvali alohida saqlanmaydi: ish kunlari va soatlari supportning HR smenasidan olinadi.
 */
export class QualitySimplify1811800000000 implements MigrationInterface {
  name = 'QualitySimplify1811800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const table of ['feedback_questions', 'feedback_responses']) {
      await queryRunner.query(`ALTER TABLE ${table} DROP CONSTRAINT IF EXISTS ${table}_target_check`);
      await queryRunner.query(`ALTER TABLE ${table} ADD CONSTRAINT ${table}_target_check CHECK (target IN ('lesson', 'support', 'manager', 'accountant'))`);
    }
    await queryRunner.query(`
      INSERT INTO feedback_questions (target, text, position)
      SELECT 'accountant', t.text, t.position FROM (VALUES
        ('Moliyaçi savolingizga javob bermay qoldimi?', 1),
        ('Moliyaçi bilan muomalada noqulaylik böldimi?', 2)) AS t(text, position)
      WHERE NOT EXISTS (SELECT 1 FROM feedback_questions WHERE target = 'accountant')`);
    // "Ha, 2+ marta" endi yo'q: eski javoblar "Ha" deb hisoblanadi.
    await queryRunner.query(`
      UPDATE feedback_responses f SET answers = (
        SELECT jsonb_object_agg(a.key, CASE WHEN a.value #>> '{}' = 'yes2' THEN to_jsonb('yes'::text) ELSE a.value END)
          FROM jsonb_each(f.answers) a)
       WHERE f.answers::text LIKE '%yes2%'`);
    await queryRunner.query(`ALTER TABLE quality_settings DROP COLUMN IF EXISTS yes2_threshold_pct`);
    await queryRunner.query(`DROP TABLE IF EXISTS support_schedules`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS support_schedules (
        user_id integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        weekdays smallint[] NOT NULL DEFAULT '{}',
        start_hour smallint NOT NULL DEFAULT 9 CHECK (start_hour BETWEEN 0 AND 23),
        end_hour smallint NOT NULL DEFAULT 18 CHECK (end_hour BETWEEN 1 AND 24),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CHECK (end_hour > start_hour))`);
    await queryRunner.query(`ALTER TABLE quality_settings ADD COLUMN IF NOT EXISTS yes2_threshold_pct smallint NOT NULL DEFAULT 20`);
    await queryRunner.query(`DELETE FROM feedback_responses WHERE target = 'accountant'`);
    await queryRunner.query(`DELETE FROM feedback_questions WHERE target = 'accountant'`);
    for (const table of ['feedback_questions', 'feedback_responses']) {
      await queryRunner.query(`ALTER TABLE ${table} DROP CONSTRAINT IF EXISTS ${table}_target_check`);
      await queryRunner.query(`ALTER TABLE ${table} ADD CONSTRAINT ${table}_target_check CHECK (target IN ('lesson', 'support', 'manager'))`);
    }
  }
}
