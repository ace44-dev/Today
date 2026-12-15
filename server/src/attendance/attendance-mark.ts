import type { DataSource, EntityManager } from 'typeorm';

/**
 * Darsga "davomatni shu odam oldi" deb yozadi — faqat birinchi marta (keyingi tahrirlar KPI egasini o'zgartirmaydi).
 * KPI summasi shu paytdagi KPI qoidasidan (kpi_rules) olinadi: o'qituvchi olsa o'qituvchi stavkasi, menejer olsa menejer stavkasi.
 */
export async function markAttendanceTaken(db: DataSource | EntityManager, lessonId: number, userId: number, role: string): Promise<void> {
  await db.query(
    `UPDATE lesson_plans SET
       attendance_kpi = CASE WHEN attendance_at IS NULL THEN
         CASE $3 WHEN 'teacher' THEN COALESCE((SELECT CASE WHEN active THEN amount ELSE 0 END FROM kpi_rules WHERE key = 'attendance_teacher'), 0)
                 WHEN 'manager' THEN COALESCE((SELECT CASE WHEN active THEN amount ELSE 0 END FROM kpi_rules WHERE key = 'attendance_manager'), 0) ELSE 0 END
         ELSE attendance_kpi END,
       attendance_by = COALESCE(attendance_by, $2),
       attendance_role = COALESCE(attendance_role, $3),
       attendance_at = COALESCE(attendance_at, now())
     WHERE id = $1`,
    [lessonId, userId, role],
  );
}
