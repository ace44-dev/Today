import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Qabul zanjiri: imtihondan keyin moliyachi o'quvchi bilan kelishadi (kelishuv),
 * menejer faqat kelishilganlarni guruhga qo'yadi. Mavjud `status` zanjiri o'zgarmaydi.
 */
export class StudentDeal1802000000000 implements MigrationInterface {
  name = 'StudentDeal1802000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE student_intakes
        ADD COLUMN IF NOT EXISTS deal_status varchar(10) NOT NULL DEFAULT 'pending',
        ADD COLUMN IF NOT EXISTS deal_note text NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS deal_by integer REFERENCES users(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS deal_at timestamptz,
        ADD COLUMN IF NOT EXISTS deal_notified_at timestamptz
    `);
    await queryRunner.query(`
      ALTER TABLE student_intakes
        ADD CONSTRAINT "CHK_student_intakes_deal_status" CHECK (deal_status IN ('pending', 'agreed', 'declined'))
    `);
    // Allaqachon guruhga qo'yilgan o'quvchilar: kelishuv tugagan hisoblanadi.
    await queryRunner.query(`
      UPDATE student_intakes SET deal_status = 'agreed', deal_notified_at = now() WHERE status = 'grouped'
    `);
    // Yangi qabul ro'yxatida (tested) allaqachon turganlar uchun takroriy bildirishnoma yuborilmasin.
    await queryRunner.query(`
      UPDATE student_intakes SET deal_notified_at = now() WHERE status = 'tested' AND deal_notified_at IS NULL
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_student_intakes_deal" ON student_intakes (deal_status) WHERE status <> 'grouped'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_student_intakes_deal"`);
    await queryRunner.query(`ALTER TABLE student_intakes DROP CONSTRAINT IF EXISTS "CHK_student_intakes_deal_status"`);
    await queryRunner.query(`
      ALTER TABLE student_intakes
        DROP COLUMN IF EXISTS deal_notified_at, DROP COLUMN IF EXISTS deal_at,
        DROP COLUMN IF EXISTS deal_by, DROP COLUMN IF EXISTS deal_note, DROP COLUMN IF EXISTS deal_status
    `);
  }
}
