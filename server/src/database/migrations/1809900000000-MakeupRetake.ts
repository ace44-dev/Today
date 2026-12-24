import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Qoldirilgan dars turlari: `absence` (o'quvchi kelmadi, support navbati) va `retake` (mavzu testida 1–2-darajada past
 * natija: mavzu qayta o'tiladi). Retake avval guruh o'qituvchisiga tushadi (`assignee = 'teacher'`), o'qituvchi o'tolmasa
 * supportga o'tkazadi. Davomat sinxroni faqat `absence` qatorlarini boshqaradi.
 */
export class MakeupRetake1809900000000 implements MigrationInterface {
  name = 'MakeupRetake1809900000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE makeup_lessons
        ADD COLUMN IF NOT EXISTS kind varchar(16) NOT NULL DEFAULT 'absence',
        ADD COLUMN IF NOT EXISTS assignee varchar(16) NOT NULL DEFAULT 'support',
        ADD COLUMN IF NOT EXISTS completed_by int REFERENCES users(id) ON DELETE SET NULL`);
    await queryRunner.query(`ALTER TABLE makeup_lessons ADD CONSTRAINT makeup_lessons_kind_chk CHECK (kind IN ('absence', 'retake'))`);
    await queryRunner.query(`ALTER TABLE makeup_lessons ADD CONSTRAINT makeup_lessons_assignee_chk CHECK (assignee IN ('support', 'teacher'))`);
    await queryRunner.query(`UPDATE makeup_lessons SET kind = 'retake' WHERE note LIKE 'Mavzu qayta ötiladi:%'`);
    await queryRunner.query(`UPDATE makeup_lessons SET completed_by = support_teacher_id WHERE status = 'done' AND completed_by IS NULL`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE makeup_lessons DROP CONSTRAINT IF EXISTS makeup_lessons_assignee_chk`);
    await queryRunner.query(`ALTER TABLE makeup_lessons DROP CONSTRAINT IF EXISTS makeup_lessons_kind_chk`);
    await queryRunner.query(`ALTER TABLE makeup_lessons DROP COLUMN IF EXISTS completed_by`);
    await queryRunner.query(`ALTER TABLE makeup_lessons DROP COLUMN IF EXISTS assignee`);
    await queryRunner.query(`ALTER TABLE makeup_lessons DROP COLUMN IF EXISTS kind`);
  }
}
