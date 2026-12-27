import type { DataSource, EntityManager } from 'typeorm';
import { LATE_HALF_NOTE } from './absence-rules.js';

type Db = DataSource | EntityManager;

/** Upsert ichida: "kech qoldi" birinchi marta belgilangan vaqt saqlanadi, boshqa holatga o'tsa tozalanadi. */
export const lateMarkedAtSql = (excluded = 'EXCLUDED', current = 'lesson_journal_entries') =>
  `CASE WHEN ${excluded}.attendance <> 'late' THEN NULL WHEN ${current}.attendance = 'late' THEN ${current}.late_marked_at ELSE now() END`;

/**
 * Darsning yarmidan keyin "kech qoldi" deb belgilanganlar "kelmadi" bo'ladi (support navbatiga tushishi uchun —
 * keyin syncMakeups chaqiriladi). Dars vaqti guruh jadvalidagi shu kunning eng erta slotidan (lateTooMuch bilan bir xil qoida).
 */
export async function applyLateRule(db: Db, lessonId: number): Promise<void> {
  await db.query(
    `UPDATE lesson_journal_entries e
        SET attendance = 'absent', lesson_grade = NULL, conduct_grade = NULL,
            note = CASE WHEN coalesce(e.note, '') = '' THEN $2 ELSE left(e.note || ' · ' || $2, 500) END, updated_at = now()
       FROM lesson_plans l
       JOIN school_groups g ON g.id = l.group_id
       CROSS JOIN LATERAL (
         SELECT (s->>'start_time')::time AS st, (s->>'end_time')::time AS en
           FROM jsonb_array_elements(g.schedule) s
          WHERE (s->>'day_of_week')::int = extract(isodow FROM l.lesson_date)::int
          ORDER BY (s->>'start_time')::time LIMIT 1) slot
      WHERE l.id = $1 AND e.lesson_id = l.id AND e.attendance = 'late' AND e.late_marked_at IS NOT NULL
        AND slot.en > slot.st
        AND e.late_marked_at > ((l.lesson_date + slot.st + (slot.en - slot.st) / 2) AT TIME ZONE 'Asia/Tashkent')`,
    [lessonId, LATE_HALF_NOTE],
  );
}
