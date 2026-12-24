import type { DataSource, EntityManager } from 'typeorm';

/**
 * Jurnaldagi "kelmadi" yozuvlarini qoldirilgan darslar ro'yxati (`makeup_lessons`) bilan moslaydi.
 * `lessonId` berilsa — faqat shu dars (davomat saqlanganda), bo'lmasa hammasi (ro'yxat ochilganda ehtiyot chorasi).
 * - yangi "kelmadi" -> `open` qator qo'shiladi va support teacherlarga bildirishnoma yuboriladi;
 * - davomat tuzatilib, o'quvchi kelgan bo'lsa, hali o'tilmagan qator bekor qilinadi;
 * - yana "kelmadi" bo'lsa va admin bekor qilmagan bo'lsa, qayta ochiladi.
 */
export async function syncMakeups(db: EntityManager | DataSource, lessonId?: number): Promise<void> {
  const only = lessonId === undefined ? '' : 'AND e.lesson_id = $1';
  const params = lessonId === undefined ? [] : [lessonId];

  const created: { lessonId: number; studentName: string; groupName: string; lessonDate: string; filialId: number | null }[] = await db.query(
    `WITH ins AS (
       INSERT INTO makeup_lessons (lesson_id, student_id)
       SELECT e.lesson_id, e.student_id
       FROM lesson_journal_entries e
       JOIN lesson_plans l ON l.id = e.lesson_id
       WHERE e.attendance = 'absent' ${only}
         AND l.lesson_date >= (SELECT makeup_from FROM makeup_settings WHERE id = 1)
       ON CONFLICT (lesson_id, student_id) DO NOTHING
       RETURNING lesson_id, student_id)
     SELECT ins.lesson_id AS "lessonId", s.full_name AS "studentName", g.name AS "groupName", l.lesson_date::text AS "lessonDate", g.filial_id AS "filialId"
     FROM ins JOIN school_students s ON s.id = ins.student_id
     JOIN lesson_plans l ON l.id = ins.lesson_id JOIN school_groups g ON g.id = l.group_id`,
    params,
  );

  await db.query(
    `UPDATE makeup_lessons m SET status = 'cancelled', support_teacher_id = NULL, updated_at = now()
     WHERE m.kind = 'absence' AND m.status IN ('open', 'assigned') ${only.replace('e.lesson_id', 'm.lesson_id')}
       AND NOT EXISTS (SELECT 1 FROM lesson_journal_entries e WHERE e.lesson_id = m.lesson_id AND e.student_id = m.student_id AND e.attendance = 'absent')`,
    params,
  );
  await db.query(
    `UPDATE makeup_lessons m SET status = 'open', updated_at = now()
     WHERE m.kind = 'absence' AND m.status = 'cancelled' AND m.completed_at IS NULL AND m.note = '' ${only.replace('e.lesson_id', 'm.lesson_id')}
       AND EXISTS (SELECT 1 FROM lesson_journal_entries e WHERE e.lesson_id = m.lesson_id AND e.student_id = m.student_id AND e.attendance = 'absent')`,
    params,
  );

  if (created.length === 0) return;
  const supports: { id: number; filialId: number | null }[] = await db.query(
    `SELECT id, filial_id AS "filialId" FROM users WHERE role = 'support_teacher' AND is_active = true`,
  );
  for (const item of created) {
    const [year, month, day] = item.lessonDate.split('-');
    // Faqat shu filialning support o'qituvchilariga (filialsiz markaziy hisoblar hammasini oladi).
    for (const support of supports.filter((one) => one.filialId === null || one.filialId === item.filialId)) {
      await db.query(
        `INSERT INTO user_notifications (user_id, kind, title, body) VALUES ($1, 'makeup_open', $2, $3)`,
        [support.id, `Yangi qoldirilgan dars: ${item.studentName}`, `${item.groupName} · ${day}.${month}.${year} darsiga kelmadi. Darsni özingizga oling.`],
      );
    }
  }
}
