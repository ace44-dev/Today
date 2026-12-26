import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 5-blok: HR va bosh menejer KPI'lari.
 * - kpi_rules: yangi qoidalar uchrashuvdagi summalar bilan, o'chiq (superadmin yoqadi).
 * - hr_probations.decided_by: ishga qabul qilgan foydalanuvchi (HR KPI'si unga).
 * - groups.activated_at / was_pending / filled_at: kutilayotgan guruh, faollashtirish va to'ldirish KPI'si (voqea vaqti).
 */
export class StaffKpi1811500000000 implements MigrationInterface {
  name = 'StaffKpi1811500000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE hr_probations ADD COLUMN IF NOT EXISTS decided_by integer REFERENCES users(id) ON DELETE SET NULL;
      ALTER TABLE groups ADD COLUMN IF NOT EXISTS activated_at timestamptz;
      ALTER TABLE groups ADD COLUMN IF NOT EXISTS was_pending boolean NOT NULL DEFAULT false;
      ALTER TABLE groups ADD COLUMN IF NOT EXISTS filled_at timestamptz;
      UPDATE groups SET activated_at = created_at WHERE activated_at IS NULL;

      INSERT INTO kpi_rules (key, role, label, hint, amount, active, sort, kind, min_percent) VALUES
        ('hr_hire_tested', 'hr', 'Test bilan ishga qabul', 'Xodim yakuniy sinov testidan ötib ishga qabul qilinsa, qabul qilgan HR ga.', 300000, false, 1, 'auto', 0),
        ('hr_tenure_3m', 'hr', 'Xodim 3 oy işladi', 'HR qabul qilgan xodim 3 oy işlasa.', 500000, false, 2, 'auto', 0),
        ('hr_tenure_6m', 'hr', 'Xodim 6 oy işladi', 'HR qabul qilgan xodim 6 oy işlasa.', 1000000, false, 3, 'auto', 0),
        ('hr_tenure_12m', 'hr', 'Xodim 1 yil işladi', 'HR qabul qilgan xodim 1 yil işlasa.', 1500000, false, 4, 'auto', 0),
        ('hr_staff_attendance', 'hr', 'Umumiy xodim davomati', 'Ötgan oy hamma xodimlar davomati shu foizdan kam bölmasa, har HR ga.', 0, false, 5, 'auto', 90),
        ('hm_group_opened', 'head_manager', 'Guruh oçib menejer biriktiriş', 'Bosh menejer guruhga menejer biriktirsa (bir guruhga bir marta).', 10000, false, 1, 'auto', 0),
        ('hm_group_filled', 'head_manager', 'Guruhni 20 taga töldiriş', 'Guruhda 20 ta öquvçi bölsa (bir marta).', 100000, false, 2, 'auto', 0),
        ('hm_group_activated', 'head_manager', 'Kutilayotgan guruhni oçiş', 'Kutilayotgan guruh kamida 7 öquvçi bilan faol bölsa.', 50000, false, 3, 'auto', 0),
        ('hm_group_fast_fill', 'head_manager', 'Guruhni bir haftada töldiriş', 'Oçilgan guruh 7 kun içida 20 taga yetsa.', 70000, false, 4, 'auto', 0)
      ON CONFLICT (key) DO NOTHING;
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`
      DELETE FROM kpi_rules WHERE key IN ('hr_hire_tested', 'hr_tenure_3m', 'hr_tenure_6m', 'hr_tenure_12m', 'hr_staff_attendance',
        'hm_group_opened', 'hm_group_filled', 'hm_group_activated', 'hm_group_fast_fill');
      ALTER TABLE groups DROP COLUMN IF EXISTS filled_at;
      ALTER TABLE groups DROP COLUMN IF EXISTS was_pending;
      ALTER TABLE groups DROP COLUMN IF EXISTS activated_at;
      ALTER TABLE hr_probations DROP COLUMN IF EXISTS decided_by;
    `);
  }
}
