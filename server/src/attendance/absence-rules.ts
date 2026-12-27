/**
 * Davomat nazorati qoidalari (uchrashuv 26.12):
 *  - o'quvchi darsning yarmidan ko'piga kechiksa — "Kelmadi" (support navbatiga tushadi);
 *  - kelmagan o'quvchi bilan menejer bog'lanib izoh yozadi; davomat olinganidan keyin belgilangan daqiqa ichida yozsa KPI.
 */
export const LATE_HALF_NOTE = 'Darsning yarmidan köpiga keçikdi';
/** "band" kabi bir so'zli izoh emas: nima gaplashilgani yozilsin. */
export const CONTACT_NOTE_MIN = 10;

/** Kech qoldi deb belgilangan vaqt dars o'rtasidan keyin bo'lsa — kelmadi hisoblanadi. */
export function lateTooMuch(markedAt: Date, start: Date, end: Date): boolean {
  if (end.getTime() <= start.getTime()) return false;
  return markedAt.getTime() > start.getTime() + (end.getTime() - start.getTime()) / 2;
}

export function contactNoteError(note: string): string | null {
  return note.trim().length >= CONTACT_NOTE_MIN ? null : `Izohni töliqroq yozing (kamida ${CONTACT_NOTE_MIN} ta belgi): kim bilan gaplaşdingiz va sababi nima.`;
}

/** Izoh davomat olinganidan keyin `minutes` daqiqa ichida yozildimi (KPI faqat shunda). */
export function contactOnTime(contactAt: Date, attendanceAt: Date, minutes: number): boolean {
  return contactAt.getTime() <= attendanceAt.getTime() + minutes * 60_000;
}
