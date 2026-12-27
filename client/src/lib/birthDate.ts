/** Tug'ilgan kunni Kun / Oy / Yil bo'laklaridan tekshirish (oy ≤ 12, kun oydagi kunlardan oshmaydi). */
export type BirthParts = { day: string; month: string; year: string };
export const splitBirth = (iso: string): BirthParts => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? { day: String(Number(m[3])), month: String(Number(m[2])), year: m[1] } : { day: "", month: "", year: "" };
};
const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** Kiritilganini tekshiradi: ISO sana yoki xato matni (to'liq kiritilmagan bo'lsa ikkalasi ham bo'sh). */
export function checkBirth(parts: BirthParts): { iso: string; error: string } {
  const { day, month, year } = parts;
  if (!day && !month && !year) return { iso: "", error: "" };
  const d = Number(day), m = Number(month), y = Number(year);
  if (month && (m < 1 || m > 12)) return { iso: "", error: "Oy 1 dan 12 gaça böladi." };
  if (day && (d < 1 || d > 31)) return { iso: "", error: "Kun 1 dan 31 gaça böladi." };
  if (!day || !month || year.length < 4) return { iso: "", error: "" };
  const thisYear = new Date().getFullYear();
  if (y < 1940 || y > thisYear) return { iso: "", error: `Yil 1940 dan ${thisYear} gaça böladi.` };
  if (d > daysIn(y, m)) return { iso: "", error: `${m}-oyda ${daysIn(y, m)} kun bor.` };
  const iso = `${year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  if (iso > new Date().toISOString().slice(0, 10)) return { iso: "", error: "Tuğilgan kun kelajakda bölişi mumkin emas." };
  return { iso, error: "" };
}

