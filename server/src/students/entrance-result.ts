/** Qabul natijasini o'quvchi yozuviga yozish (oddiy daraja testi, CEFR va skill imtihoni uchun umumiy). */
type Db = { query: (sql: string, params?: unknown[]) => Promise<unknown> };

export type EntranceResultEntry = {
  subject: string;
  score: number;
  total: number;
  reached_level: number;
  completed_at: string;
  [key: string]: unknown;
};

const firstRow = (rows: unknown) => (Array.isArray(rows) && Array.isArray(rows[0]) ? rows[0][0] : Array.isArray(rows) ? rows[0] : undefined) as { fullName?: string } | undefined;

/** Hamma fanlardan test o'tgach moliyachiga "suhbat kutmoqda" bildirishnomasi (bir marta). */
export async function notifyDealPending(db: Db, id: string) {
  const row = firstRow(await db.query(
    `UPDATE student_intakes SET deal_notified_at = now()
     WHERE id = $1 AND status = 'tested' AND deal_status = 'pending' AND deal_notified_at IS NULL
     RETURNING full_name AS "fullName"`, [id]));
  if (!row) return;
  await db.query(
    `INSERT INTO user_notifications (user_id, kind, title, body)
     SELECT id, 'deal_pending', 'Yangi o‘quvchi suhbat kutmoqda', $1 FROM users
     WHERE role = 'accountant' AND is_active AND filial_id = (SELECT filial_id FROM student_intakes WHERE id = $2)`,
    [`${row.fullName} imtihondan ötdi. Kurs narxlari haqida kelişing.`, id]);
}

/**
 * Fan natijasini `test_results` ga qo'shadi (shu fandagi eskisi almashadi), imtihon holatini yakunlaydi va
 * hamma fanlar topshirilgan bo'lsa o'quvchini "tested" qiladi.
 */
export async function recordEntranceResult(db: Db, studentId: string, entry: EntranceResultEntry) {
  const row = firstRow(await db.query(`SELECT subjects, test_results AS "testResults", status FROM student_intakes WHERE id = $1 FOR UPDATE`, [studentId])) as unknown as
    { subjects: string[]; testResults: EntranceResultEntry[] | null; status: string } | undefined;
  if (!row) return;
  const results = [...(row.testResults ?? []).filter((item) => item.subject !== entry.subject), entry];
  const allTested = row.subjects.every((name) => results.some((item) => item.subject === name));
  await db.query(
    `UPDATE student_intakes
     SET test_results = $2::jsonb, exam_status = 'completed', test_started_at = NULL,
         status = CASE WHEN status = 'grouped' THEN 'grouped' WHEN $3::boolean THEN 'tested' ELSE 'testing' END
     WHERE id = $1`,
    [studentId, JSON.stringify(results), allTested]);
  await notifyDealPending(db, studentId);
}
