import type { DataSource, EntityManager } from 'typeorm';

type Db = DataSource | EntityManager;

/** Jadval bo'yicha avtomatik yaratilgan, mavzusi hali kiritilmagan darslar shu matn bilan turadi. */
export const PLACEHOLDER_TOPIC = 'Mavzu kiritilmagan';

/** Oldinga necha kunlik darslar tayyorlab qo'yiladi. */
export const LESSON_WINDOW_DAYS = 14;

/**
 * Menejer guruhi bilan bog'langan (`admin_group_id`) jurnal guruhi uchun jadvaldagi kunlarga
 * dars rejalarini yaratadi (mavjudlariga tegmaydi). `fromDate` — YYYY-MM-DD, null bo'lsa bugun.
 * Mavzuni keyinroq menejer yoki admin o'zgartiradi (`POST /school/admin/lesson-plans`).
 */
export async function generateLessonPlans(db: Db, schoolGroupId: number, fromDate: string | null, days: number) {
  await db.query(
    `INSERT INTO lesson_plans (group_id, lesson_date, topic, created_by)
     SELECT g.id, d::date, $4, t.user_id
     FROM school_groups g
     JOIN teachers t ON t.id = g.teacher_id
     CROSS JOIN generate_series(COALESCE($2::date, CURRENT_DATE), COALESCE($2::date, CURRENT_DATE) + $3::int, '1 day') AS d
     WHERE g.id = $1 AND g.admin_group_id IS NOT NULL
       AND EXISTS (
         SELECT 1 FROM jsonb_array_elements(g.schedule) s
         WHERE (s->>'day_of_week')::int = extract(isodow FROM d)::int
       )
     ON CONFLICT (group_id, lesson_date) DO NOTHING`,
    [schoolGroupId, fromDate, days, PLACEHOLDER_TOPIC],
  );
}

/**
 * Jadval o'zgarganda: bugundan keyingi, avtomatik yaratilgan (mavzu kiritilmagan, jurnal to'ldirilmagan)
 * va endi jadvalda yo'q kunlardagi darslar olib tashlanadi; yangi kunlar uchun darslar yaratiladi.
 */
export async function refreshLessonPlans(db: Db, schoolGroupId: number) {
  await db.query(
    `DELETE FROM lesson_plans l
     USING school_groups g
     WHERE g.id = l.group_id AND l.group_id = $1
       AND l.lesson_date >= CURRENT_DATE AND l.topic = $2
       AND NOT EXISTS (SELECT 1 FROM lesson_journal_entries e WHERE e.lesson_id = l.id)
       AND NOT EXISTS (
         SELECT 1 FROM jsonb_array_elements(g.schedule) s
         WHERE (s->>'day_of_week')::int = extract(isodow FROM l.lesson_date)::int
       )`,
    [schoolGroupId, PLACEHOLDER_TOPIC],
  );
  await generateLessonPlans(db, schoolGroupId, null, LESSON_WINDOW_DAYS);
}
