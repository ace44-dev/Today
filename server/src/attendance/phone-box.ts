/**
 * Telefon qutisi: o'quvchi darsga kirishdan oldin telefonini qutiga soladi va quti yonidagi QR kodni skanerlaydi.
 * QR Telegram botni `/start phone` bilan ochadi, bot shu kun uchun "topshirdi" deb yozadi.
 * Darsda o'qituvchi faqat topshirmagan, kelgan o'quvchidan sababini so'raydi. Jarima yo'q.
 */
export const PHONE_REASONS = ['no_phone', 'not_brought', 'sent'] as const;
export type PhoneReason = (typeof PHONE_REASONS)[number];

/** handed — topshirdi (o'qituvchi tegmaydi); check — sababini so'rash kerak; skip — hisobga kirmaydi. */
export type PhoneState = 'handed' | PhoneReason | 'check' | 'skip';

export type PhoneRow = {
  attendance: string | null;
  handedAt: unknown;
  reason: string | null;
  hasPhone: boolean | null;
  bringsPhone: boolean | null;
};

export function phoneStateOf(row: PhoneRow): PhoneState {
  if (row.attendance === 'absent') return 'skip';
  if (row.handedAt) return 'handed';
  if (row.reason && (PHONE_REASONS as readonly string[]).includes(row.reason)) return row.reason as PhoneReason;
  if (row.hasPhone === false || row.bringsPhone === false) return 'skip';
  return 'check';
}

/** `/start phone` (QR havolasi `?start=phone`). */
export function isPhoneStart(text?: string): boolean {
  return /^\/start(@\w+)?\s+phone(_\d+)?\s*$/.test(text ?? '');
}

export const phoneQrUrl = (botUsername: string) => `https://t.me/${botUsername.replace(/^@/, '')}?start=phone`;

export function summarizePhones(states: PhoneState[]) {
  const count = (state: PhoneState) => states.filter((item) => item === state).length;
  return { handed: count('handed'), check: count('check'), noPhone: count('no_phone'), notBrought: count('not_brought'), sent: count('sent') };
}

type Db = { query: (sql: string, params?: unknown[]) => Promise<unknown[]> };

/** O'quvchi ilovasida skanerlangan matn quti QR kodimi (`t.me/<bot>?start=phone`). */
export function isPhoneQr(text: string): boolean {
  return /^(https?:\/\/)?t\.me\/\w+\?start=phone(_\d+)?$/.test(text.trim());
}

/** O'quvchi uchun bugungi topshirishni yozadi; bir kunda birinchi vaqt saqlanadi. */
export async function recordStudentHandin(db: Db, studentId: number, day: string): Promise<Date> {
  const [row] = (await db.query(
    `INSERT INTO phone_handins (student_id, day, handed_at) VALUES ($1, $2, now())
     ON CONFLICT (student_id, day) DO UPDATE SET handed_at = coalesce(phone_handins.handed_at, now())
     RETURNING handed_at AS "handedAt"`,
    [studentId, day],
  )) as { handedAt: Date }[];
  return row.handedAt;
}

/**
 * Bot chaqiradi: Telegram hisobiga bog'langan faol o'quvchi uchun bugungi topshirishni yozadi.
 * O'quvchi topilmasa null.
 */
export async function recordPhoneHandin(db: Db, telegramUserId: string, day: string) {
  const [student] = (await db.query(
    `SELECT id, full_name AS "fullName" FROM school_students WHERE telegram_user_id = $1 AND is_active = true LIMIT 1`,
    [telegramUserId],
  )) as { id: number; fullName: string }[];
  if (!student) return null;
  const handedAt = await recordStudentHandin(db, Number(student.id), day);
  return { studentId: Number(student.id), fullName: student.fullName, handedAt };
}

/** Toshkent bo'yicha bugungi sana (YYYY-MM-DD). */
export const phoneDay = (now = new Date()) => now.toLocaleDateString('sv-SE', { timeZone: 'Asia/Tashkent' });
