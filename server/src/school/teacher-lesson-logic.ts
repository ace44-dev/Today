/** O'qituvchi darsi: "Darsni boşladim" / "Darsni tugatdim" qoidalari. Vaqtlar kun boshidan daqiqada (Toshkent). */

/** "Boşladim" darsdan shuncha daqiqa oldin ochiladi. */
export const START_EARLY_MIN = 10;
/** Ketma-ket darslar: oldingi dars shuncha daqiqa ichida tugagan bo'lsa, kechikishdan shuncha daqiqa ayiriladi. */
export const BACK_TO_BACK_MIN = 10;

/** Kechikish daqiqalari. Oldingi dars shu darsdan ≤ 10 daqiqa oldin tugagan bo'lsa, 10 daqiqa bepul. */
export function lessonLateMinutes(startMin: number, pressedMin: number, prevEndMin: number | null): number {
  const late = Math.max(0, pressedMin - startMin);
  const backToBack = prevEndMin !== null && startMin - prevEndMin <= BACK_TO_BACK_MIN && startMin >= prevEndMin;
  return backToBack ? Math.max(0, late - BACK_TO_BACK_MIN) : late;
}

export function canStartLesson(startMin: number, endMin: number, nowMin: number): boolean {
  return nowMin >= startMin - START_EARLY_MIN && nowMin < endMin;
}

export function canEndLesson(endMin: number, nowMin: number): boolean {
  return nowMin >= endMin;
}

/** Oy bo'yicha dars jarimasi: har kechikkan daqiqa + hududdan tashqarida tugatilgan har dars. */
export function lessonFine(rows: { lateMin: number; outside: boolean }[], perMin: number, outsidePenalty: number): number {
  let total = 0;
  for (const row of rows) {
    total += Math.max(0, row.lateMin) * Math.max(0, perMin);
    if (row.outside) total += Math.max(0, outsidePenalty);
  }
  return Math.round(total);
}

export interface ScheduleSlot { day_of_week: number; start_time: string; end_time: string }
export interface DaySlot { groupId: number; startTime: string; endTime: string; startMin: number; endMin: number }

const toMin = (value: string) => { const [h, m] = value.split(':'); return Number(h) * 60 + Number(m); };
const hhmm = (value: string) => value.slice(0, 5);

/** Guruhlar jadvalidan berilgan hafta kunidagi darslar (1 = dushanba ... 7 = yakshanba), boshlanishi bo'yicha. */
export function slotsForDay(groups: { id: number; schedule: ScheduleSlot[] | null }[], weekday: number): DaySlot[] {
  return groups
    .flatMap((g) => (Array.isArray(g.schedule) ? g.schedule : [])
      .filter((s) => Number(s.day_of_week) === weekday && s.start_time && s.end_time)
      .map((s) => ({ groupId: g.id, startTime: hhmm(s.start_time), endTime: hhmm(s.end_time), startMin: toMin(s.start_time), endMin: toMin(s.end_time) })))
    .sort((a, b) => a.startMin - b.startMin || a.groupId - b.groupId);
}

/** Shu o'qituvchining shu kundagi, berilgan boshlanishdan oldin tugagan eng so'nggi darsi (ketma-ket dars uchun). */
export function prevEndBefore(slots: DaySlot[], startMin: number): number | null {
  let best: number | null = null;
  for (const s of slots) if (s.endMin <= startMin && (best === null || s.endMin > best)) best = s.endMin;
  return best;
}

export type LessonState = 'upcoming' | 'ready' | 'running' | 'can_end' | 'ended' | 'missed' | 'not_ended' | 'no_record';

/** Dars holati: tugma qaysi bo'lishini va nazorat ekranidagi belgini aniqlaydi. */
export function lessonState(
  slot: { startMin: number; endMin: number },
  record: { startedAt: string | null; endedAt: string | null; missed: boolean } | null,
  nowMin: number,
  isToday: boolean,
): LessonState {
  if (record?.endedAt) return 'ended';
  if (record?.startedAt) {
    if (!isToday) return 'not_ended';
    return canEndLesson(slot.endMin, nowMin) ? 'can_end' : 'running';
  }
  if (record?.missed) return 'missed';
  // O'tgan kunda yozuv umuman yo'q (tizim hali yo'q edi yoki tekshiruv ishlamagan): "Boşlanmadi" emas, belgisiz.
  if (!isToday) return 'no_record';
  if (nowMin >= slot.endMin) return 'missed';
  return canStartLesson(slot.startMin, slot.endMin, nowMin) ? 'ready' : 'upcoming';
}

/** "Boşlanmadi" tekshiruvi oralig'i: faqat oxirgi shuncha daqiqada tugagan darslar (jadval kun o'rtasida o'zgarsa eski vaqtlar jarimaga tushmaydi). */
export const MISSED_SWEEP_WINDOW_MIN = 60;

export function missedSweepDue<T extends { endMin: number }>(slots: T[], nowMin: number, windowMin = MISSED_SWEEP_WINDOW_MIN): T[] {
  return slots.filter((s) => s.endMin <= nowMin && s.endMin >= nowMin - windowMin);
}

/** YYYY-MM-DD ko'rinishidagi haqiqiy sana. */
export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
