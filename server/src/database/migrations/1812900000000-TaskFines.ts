import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Vazifa muddati jarimasi: muddati o'tgan va o'z vaqtida bajarilmagan har vazifa uchun oylikdan ayriladi.
 * - hr_pay_settings.task_overdue_penalty: har vazifa uchun summa (Yoshulli Jarimalar sahifasida qo'yadi).
 * - hr_payroll.task_overdue / task_fine: oylik varaqasidagi son va summa.
 * - hr_fines: yangi 'task' turi.
 */
const KINDS = `'late', 'leave', 'exam', 'absent', 'course', 'early', 'break', 'no_checkout', 'permit', 'lesson', 'weekly_review'`;

export class TaskFines1812900000000 implements MigrationInterface {
  name = 'TaskFines1812900000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE hr_pay_settings ADD COLUMN IF NOT EXISTS task_overdue_penalty numeric(14,2);
      ALTER TABLE hr_payroll ADD COLUMN IF NOT EXISTS task_overdue integer NOT NULL DEFAULT 0;
      ALTER TABLE hr_payroll ADD COLUMN IF NOT EXISTS task_fine numeric(14,2) NOT NULL DEFAULT 0;
      ALTER TABLE hr_fines DROP CONSTRAINT IF EXISTS hr_fines_kind_check;
      ALTER TABLE hr_fines ADD CONSTRAINT hr_fines_kind_check CHECK (kind = ANY (ARRAY[${KINDS}, 'task']));
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`
      DELETE FROM hr_fines WHERE kind = 'task';
      ALTER TABLE hr_fines DROP CONSTRAINT IF EXISTS hr_fines_kind_check;
      ALTER TABLE hr_fines ADD CONSTRAINT hr_fines_kind_check CHECK (kind = ANY (ARRAY[${KINDS}]));
      ALTER TABLE hr_payroll DROP COLUMN IF EXISTS task_fine;
      ALTER TABLE hr_payroll DROP COLUMN IF EXISTS task_overdue;
      ALTER TABLE hr_pay_settings DROP COLUMN IF EXISTS task_overdue_penalty;
    `);
  }
}
