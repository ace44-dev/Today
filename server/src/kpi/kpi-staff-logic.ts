/** HR va bosh menejer KPI'lari uchun sof qoidalar (summalar kpi_rules da). */

/** Guruh "to'ldi" deb hisoblanadigan a'zolar soni. */
export const FILLED_COUNT = 20;
/** Kutilayotgan guruh faollashganda kerak bo'lgan eng kam a'zo. */
export const ACTIVATE_MIN = 7;
/** Faollashgandan keyin shu kun ichida to'lsa — tez to'ldirish. */
export const FAST_FILL_DAYS = 7;
/** Guruh KPI'lari shu vaqtdan keyin ochilgan guruhlarga (eski to'la guruhlar uchun birdaniga yozilmasin). */
export const GROUP_KPI_SINCE = '2026-12-26T00:00:00+05:00';
/** O'quvchi saqlab qolish (3/6/12 oy) KPI'si shu sanadan keyin guruhga qo'shilganlarga. */
export const STUDENT_TENURE_SINCE = '2026-12-01T00:00:00+05:00';

export type TenureMilestone = '3m' | '6m' | '12m';
const MILESTONES: Array<[TenureMilestone, number]> = [['3m', 3], ['6m', 6], ['12m', 12]];

/** `YYYY-MM-DD` ga N oy qo'shadi; oy oxiri qisqaroq oyga tushsa, o'sha oyning oxirgi kuni. */
function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const total = (m - 1) + months;
  const year = y + Math.floor(total / 12);
  const month = (total % 12) + 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

/** Ishga qabuldan bugungacha o'tgan staj bosqichlari (3 oy, 6 oy, 1 yil). */
export function tenureMilestones(hireDate: string, today: string): TenureMilestone[] {
  return MILESTONES.filter(([, months]) => addMonths(hireDate, months) <= today).map(([key]) => key);
}

/** Umumiy xodim davomati foizi (butun): (kelgan + haqli ta'til) / rejadagi ish kunlari. Reja 0 bo'lsa null. */
export function attendanceRate(rows: Array<{ planned: number; present: number; paidLeave: number }>): number | null {
  const planned = rows.reduce((s, r) => s + r.planned, 0);
  if (planned <= 0) return null;
  const done = rows.reduce((s, r) => s + r.present + r.paidLeave, 0);
  return Math.floor((Math.min(done, planned) / planned) * 100);
}

/**
 * To'ldirish KPI'lari voqea vaqtiga qarab: guruh 20 ga birinchi marta yetgan vaqt (`filledAt`).
 * Tez to'ldirish: kutilayotgan guruh ochilgandan keyin FAST_FILL_DAYS ichida to'lgan.
 * Faollashtirish KPI'si guruh ochilgan paytning o'zida yoziladi (kamida ACTIVATE_MIN a'zo bilan).
 */
export function groupAwards(g: { filledAt: Date | null; activatedAt: Date | null; wasPending: boolean }) {
  const filled = !!g.filledAt;
  const fastFill = filled && g.wasPending && !!g.activatedAt
    && g.filledAt!.getTime() - g.activatedAt.getTime() <= FAST_FILL_DAYS * 86_400_000;
  return { filled, fastFill };
}

/** Kutilayotgan guruhni ochish mumkinmi: kamida ACTIVATE_MIN a'zo. */
export function canActivate(members: number): boolean {
  return members >= ACTIVATE_MIN;
}
