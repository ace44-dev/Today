import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Yo'riqnoma va sinov testi (egasi qarori 26.12, uchrashuvdagi 63, 64-bandlar):
 * - yo'riqnoma doim ochiq va jarimasiz: "asosiy kurs" yakuniy imtihoni, minimal foiz va kurs jarimasi olib tashlanadi;
 * - sinov testiga alohida varaq kiritilmaydi: u yo'riqnoma darslari savollaridan tuziladi, shuning uchun
 *   "Sinov testlari" (purpose = 'hiring') varaqlari o'chiriladi va eski (varaqqa bog'langan) sinov rejalari tozalanadi.
 * Eski ustunlar (kind, pass_percent, exam_*) qoladi, faqat bo'shatiladi.
 */
export class GuidesNoExam1811900000000 implements MigrationInterface {
  name = 'GuidesNoExam1811900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE hr_guides SET kind = 'public', pass_percent = NULL, exam_question_count = NULL, exam_duration_min = NULL, exam_questions = '[]'::jsonb
       WHERE kind <> 'public' OR pass_percent IS NOT NULL OR exam_question_count IS NOT NULL OR exam_duration_min IS NOT NULL
          OR jsonb_array_length(exam_questions) > 0`);
    await queryRunner.query(`DROP TABLE IF EXISTS hr_guide_exam_takers`);
    await queryRunner.query(`DROP TABLE IF EXISTS hr_guide_exams`);
    await queryRunner.query(`UPDATE hr_pay_settings SET course_exam_penalty = 0 WHERE course_exam_penalty <> 0`);
    // Sinov rejasi endi yo'riqnoma darslariga ({ lessonId, count }); varaqqa bog'langan eskilari yaroqsiz.
    await queryRunner.query(`UPDATE hr_probations SET test_plan = NULL WHERE test_plan IS NOT NULL AND test_plan::text LIKE '%paperId%'`);
    await queryRunner.query(`DELETE FROM hr_test_papers WHERE purpose = 'hiring'`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // O'chirilgan varaqlar va imtihon natijalari qaytmaydi; faqat jadvallar tuzilishi tiklanadi.
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS hr_guide_exams (
        id serial PRIMARY KEY,
        guide_id int NOT NULL REFERENCES hr_guides(id) ON DELETE CASCADE,
        exam_date date NOT NULL,
        notify_days int NOT NULL DEFAULT 3 CHECK (notify_days BETWEEN 0 AND 30),
        note varchar(300),
        status varchar(10) NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'cancelled')),
        announced_at timestamptz,
        reminded_at timestamptz,
        closed_at timestamptz,
        created_by int REFERENCES users(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS hr_guide_exams_date_idx ON hr_guide_exams (exam_date, status);
      CREATE TABLE IF NOT EXISTS hr_guide_exam_takers (
        exam_id int NOT NULL REFERENCES hr_guide_exams(id) ON DELETE CASCADE,
        employee_id int NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        status varchar(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'started', 'done', 'missed')),
        items jsonb,
        answers jsonb,
        percent int,
        passed boolean,
        started_at timestamptz,
        finished_at timestamptz,
        PRIMARY KEY (exam_id, employee_id)
      )`);
  }
}
