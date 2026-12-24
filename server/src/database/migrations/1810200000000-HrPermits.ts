import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Ruxsat, erta ketish, tanaffus va davomat KPI'si:
 * - so'rov turlari: erta ketish (`early_leave`) va kech kelish (`late_arrival`), `time_at` vaqti bilan;
 *   menejer bosqichi (`manager_*`): avval filial menejeri, oxirgi qaror HR'da.
 * - davomat: tanaffusga chiqish/qaytish, tanaffusdan kechikish, ruxsat bilan o'tkazilgan daqiqalar (`permit_min`).
 * - jarima sozlamalari: ruxsatsiz erta ketish, tanaffusdan kech qaytish, chiqish qayd etilmagan kun, ruxsat bilan (yengil).
 * - oylik: shu jarimalar va davomat KPI'si (`attendance_bonus`).
 * - KPI qoidasi `staff_attendance`: pog'onalar `levels` da (label = foiz, amount = summa).
 */
export class HrPermits1810200000000 implements MigrationInterface {
  name = 'HrPermits1810200000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE hr_leave_requests DROP CONSTRAINT IF EXISTS hr_leave_requests_kind_check;
      ALTER TABLE hr_leave_requests ADD CONSTRAINT hr_leave_requests_kind_check
        CHECK (kind IN ('vacation', 'sick', 'day_off', 'unpaid', 'early_leave', 'late_arrival'));
      ALTER TABLE hr_leave_requests
        ADD COLUMN IF NOT EXISTS time_at time,
        ADD COLUMN IF NOT EXISTS manager_status varchar(10) CHECK (manager_status IN ('pending', 'approved', 'rejected')),
        ADD COLUMN IF NOT EXISTS manager_by integer REFERENCES users(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS manager_at timestamptz,
        ADD COLUMN IF NOT EXISTS manager_note varchar(300);

      ALTER TABLE hr_attendance
        ADD COLUMN IF NOT EXISTS break_out_at timestamptz,
        ADD COLUMN IF NOT EXISTS break_in_at timestamptz,
        ADD COLUMN IF NOT EXISTS break_late_min integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS permit_min integer NOT NULL DEFAULT 0;

      ALTER TABLE hr_pay_settings
        ADD COLUMN IF NOT EXISTS early_penalty_per_min numeric(14,2),
        ADD COLUMN IF NOT EXISTS break_penalty_per_min numeric(14,2),
        ADD COLUMN IF NOT EXISTS no_checkout_penalty numeric(14,2),
        ADD COLUMN IF NOT EXISTS permit_penalty_per_min numeric(14,2),
        ADD COLUMN IF NOT EXISTS permit_day_penalty numeric(14,2);

      ALTER TABLE hr_payroll
        ADD COLUMN IF NOT EXISTS early_min integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS early_fine numeric(14,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS break_late_min integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS break_fine numeric(14,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS no_checkout_days integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS no_checkout_fine numeric(14,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS permit_min integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS permit_days integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS permit_fine numeric(14,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS attendance_pct numeric(5,1),
        ADD COLUMN IF NOT EXISTS attendance_bonus numeric(14,2) NOT NULL DEFAULT 0;

      ALTER TABLE hr_fines DROP CONSTRAINT IF EXISTS hr_fines_kind_check;
      ALTER TABLE hr_fines ADD CONSTRAINT hr_fines_kind_check
        CHECK (kind IN ('late', 'leave', 'exam', 'absent', 'course', 'early', 'break', 'no_checkout', 'permit'));

      INSERT INTO kpi_rules (key, role, label, hint, amount, active, sort, kind, levels)
      VALUES ('staff_attendance', 'staff', 'Davomat', 'Oy davomati shu foizga yetsa (masalan 95 %) xodimga beriladi. Eng yuqori yetgan pog‘ona olinadi, oylikka qöşiladi.',
              0, false, 1, 'auto', '[]'::jsonb)
      ON CONFLICT (key) DO NOTHING;
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM kpi_rules WHERE key = 'staff_attendance';
      ALTER TABLE hr_fines DROP CONSTRAINT IF EXISTS hr_fines_kind_check;
      ALTER TABLE hr_fines ADD CONSTRAINT hr_fines_kind_check CHECK (kind IN ('late', 'leave', 'exam', 'absent', 'course'));
      ALTER TABLE hr_payroll DROP COLUMN IF EXISTS early_min, DROP COLUMN IF EXISTS early_fine, DROP COLUMN IF EXISTS break_late_min,
        DROP COLUMN IF EXISTS break_fine, DROP COLUMN IF EXISTS no_checkout_days, DROP COLUMN IF EXISTS no_checkout_fine,
        DROP COLUMN IF EXISTS permit_min, DROP COLUMN IF EXISTS permit_days, DROP COLUMN IF EXISTS permit_fine,
        DROP COLUMN IF EXISTS attendance_pct, DROP COLUMN IF EXISTS attendance_bonus;
      ALTER TABLE hr_pay_settings DROP COLUMN IF EXISTS early_penalty_per_min, DROP COLUMN IF EXISTS break_penalty_per_min,
        DROP COLUMN IF EXISTS no_checkout_penalty, DROP COLUMN IF EXISTS permit_penalty_per_min, DROP COLUMN IF EXISTS permit_day_penalty;
      ALTER TABLE hr_attendance DROP COLUMN IF EXISTS break_out_at, DROP COLUMN IF EXISTS break_in_at,
        DROP COLUMN IF EXISTS break_late_min, DROP COLUMN IF EXISTS permit_min;
      ALTER TABLE hr_leave_requests DROP COLUMN IF EXISTS time_at, DROP COLUMN IF EXISTS manager_status, DROP COLUMN IF EXISTS manager_by,
        DROP COLUMN IF EXISTS manager_at, DROP COLUMN IF EXISTS manager_note;
      DELETE FROM hr_leave_requests WHERE kind IN ('early_leave', 'late_arrival');
      ALTER TABLE hr_leave_requests DROP CONSTRAINT IF EXISTS hr_leave_requests_kind_check;
      ALTER TABLE hr_leave_requests ADD CONSTRAINT hr_leave_requests_kind_check CHECK (kind IN ('vacation', 'sick', 'day_off', 'unpaid'));
    `);
  }
}
