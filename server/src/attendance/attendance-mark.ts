import type { DataSource, EntityManager } from 'typeorm';

/**
 * Darsga "davomatni shu odam oldi" deb yozadi — faqat birinchi marta (keyingi tahrirlar KPI egasini o'zgartirmaydi).
 * KPI summasi shu paytdagi sozlamadan olinadi: o'qituvchi olsa o'qituvchi stavkasi, menejer olsa menejer stavkasi.
 */
export async function markAttendanceTaken(db: DataSource | EntityManager, lessonId: number, userId: number, role: string): Promise<void> {
  await db.query(
    `UPDATE lesson_plans SET
       attendance_kpi = CASE WHEN attendance_at IS NULL THEN
         CASE $3 WHEN 'teacher' THEN (SELECT teacher_kpi FROM attendance_settings WHERE id = 1)
                 WHEN 'manager' THEN (SELECT manager_kpi FROM attendance_settings WHERE id = 1) ELSE 0 END
         ELSE attendance_kpi END,
       attendance_by = COALESCE(attendance_by, $2),
       attendance_role = COALESCE(attendance_role, $3),
       attendance_at = COALESCE(attendance_at, now())
     WHERE id = $1`,
    [lessonId, userId, role],
  );
}
