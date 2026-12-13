import type { DataSource, EntityManager } from 'typeorm';

type Db = DataSource | EntityManager;

/**
 * Davomatni o'qituvchi dars boshlanganidan `grace_minutes` (odatda 15) daqiqa ichida olishi kerak.
 * Shundan keyin davomatni menejer oladi (Davomat stoli). Dars boshlanish vaqti guruh jadvalidan olinadi.
 */
export type AttendanceState =
  | 'open' // hali olinmagan, o'qituvchi ola oladi
  | 'locked' // vaqt o'tgan, olinmagan: faqat menejer oladi
  | 'taken' // o'qituvchi olgan
  | 'taken_by_staff'; // menejer yoki superadmin olgan: o'qituvchi davomatni o'zgartira olmaydi

export type AttendanceWindow = {
  state: AttendanceState;
  /** Dars boshlanish vaqti (ISO) yoki jadvalda shu kun bo'lmasa null. */
  startsAt: string | null;
  /** O'qituvchi davomat ola oladigan oxirgi vaqt (ISO) yoki null. */
  deadlineAt: string | null;
  graceMinutes: number;
};

/** `l` — lesson_plans, `g` — school_groups: shu kundagi eng erta dars boshlanishi (Toshkent vaqti). */
export const lessonStartsAtSql = (l = 'l', g = 'g') => `(
  (${l}.lesson_date + (
    SELECT min((s->>'start_time')::time) FROM jsonb_array_elements(${g}.schedule) s
    WHERE (s->>'day_of_week')::int = extract(isodow FROM ${l}.lesson_date)::int
  )) AT TIME ZONE 'Asia/Tashkent'
)`;

/** SELECT ro'yxatiga qo'shiladigan ustunlar: "attendanceAt", "attendanceRole", "startsAt", "deadlineAt", "expired". */
export const attendanceColumnsSql = (l = 'l', g = 'g') => `
  ${l}.attendance_at AS "attendanceAt", ${l}.attendance_role AS "attendanceRole",
  ${lessonStartsAtSql(l, g)} AS "startsAt",
  ${lessonStartsAtSql(l, g)} + make_interval(mins => (SELECT grace_minutes FROM attendance_settings WHERE id = 1)) AS "deadlineAt",
  COALESCE(now() > ${lessonStartsAtSql(l, g)} + make_interval(mins => (SELECT grace_minutes FROM attendance_settings WHERE id = 1)), false) AS "expired"`;

type Row = {
  attendanceAt: Date | string | null;
  attendanceRole: string | null;
  startsAt: Date | string | null;
  deadlineAt: Date | string | null;
  expired: boolean;
};

const iso = (value: Date | string | null) => (value ? new Date(value).toISOString() : null);

export function attendanceWindowOf(row: Row, graceMinutes: number): AttendanceWindow {
  const state: AttendanceState = row.attendanceAt
    // Eski darslarda (migratsiyadan oldin) rol yozilmagan: ularni o'qituvchi olgan deb hisoblaymiz.
    ? (row.attendanceRole === 'manager' || row.attendanceRole === 'superadmin' ? 'taken_by_staff' : 'taken')
    : (row.expired ? 'locked' : 'open');
  return { state, startsAt: iso(row.startsAt), deadlineAt: iso(row.deadlineAt), graceMinutes };
}

export async function getGraceMinutes(db: Db): Promise<number> {
  const [row] = await db.query(`SELECT grace_minutes AS "graceMinutes" FROM attendance_settings WHERE id = 1`);
  return Number(row?.graceMinutes ?? 15);
}

export async function windowOfLesson(db: Db, lessonId: number): Promise<AttendanceWindow | null> {
  const [row] = await db.query(
    `SELECT ${attendanceColumnsSql()} FROM lesson_plans l JOIN school_groups g ON g.id = l.group_id WHERE l.id = $1`,
    [lessonId],
  );
  if (!row) return null;
  return attendanceWindowOf(row, await getGraceMinutes(db));
}
