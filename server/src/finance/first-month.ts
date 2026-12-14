/**
 * Birinchi oy to'lovi taklifi: o'quvchi dars boshlagan kundan oy oxirigacha qolgan darslar ulushi.
 * Guruh jadvali bo'lsa darslar sonidan, bo'lmasa kalendar kunlaridan hisoblanadi. Yakuniy summani moliyachi o'zi kiritadi.
 */
export type FirstMonthInput = {
  monthlyFee: number;
  /** Birinchi dars (yoki guruhga qo'shilgan) sana, `YYYY-MM-DD`. */
  startDate: string;
  /** Haftada dars o'tiladigan kunlar (0 = yakshanba ... 6 = shanba). Bo'sh bo'lsa kalendar kunlari olinadi. */
  weekdays: number[];
};

export type FirstMonthSuggestion = { amount: number; remaining: number; total: number; basis: 'lessons' | 'days' };

const ROUND_TO = 1000;

export function suggestFirstMonthFee(input: FirstMonthInput): FirstMonthSuggestion {
  const [year, month, day] = input.startDate.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const days = [...new Set(input.weekdays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))];
  let total = daysInMonth;
  let remaining = daysInMonth - day + 1;
  let basis: FirstMonthSuggestion['basis'] = 'days';
  if (days.length > 0) {
    total = 0; remaining = 0; basis = 'lessons';
    for (let d = 1; d <= daysInMonth; d += 1) {
      if (!days.includes(new Date(Date.UTC(year, month - 1, d)).getUTCDay())) continue;
      total += 1;
      if (d >= day) remaining += 1;
    }
    if (total === 0) { total = daysInMonth; remaining = daysInMonth - day + 1; basis = 'days'; }
  }
  const raw = (Math.max(input.monthlyFee, 0) * remaining) / total;
  return { amount: Math.round(raw / ROUND_TO) * ROUND_TO, remaining, total, basis };
}
