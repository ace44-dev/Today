/**
 * O'zbekcha (lotin) sanalar. Brauzerlarning `toLocaleDateString('uz-UZ')` natijasi
 * ishonchsiz: oy va hafta kunlari nomlari o'rniga "M12", "Tue" chiqishi mumkin.
 */
const MONTHS_LONG = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const MONTHS_SHORT = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
// Date.getDay(): 0 = yakshanba
const WEEKDAYS_LONG = ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba'];
const WEEKDAYS_SHORT = ['yak', 'dush', 'sesh', 'chor', 'pay', 'juma', 'shan'];

export interface UzDateParts {
  weekday?: 'long' | 'short';
  month?: 'long' | 'short';
  year?: boolean;
}

/**
 * Misollar (2026-12-02, chorshanba):
 *   {}                                        -> "2"
 *   { month: 'short' }                        -> "2-dek"
 *   { month: 'long', weekday: 'long' }        -> "chorshanba, 2-dekabr"
 *   { month: 'short', weekday: 'short' }      -> "chor, 2-dek"
 *   { month: 'short', year: true }            -> "2-dek, 2026"
 */
export function formatUzDate(date: Date, parts: UzDateParts = {}): string {
  const day = date.getDate();
  const base = parts.month
    ? `${day}-${(parts.month === 'long' ? MONTHS_LONG : MONTHS_SHORT)[date.getMonth()]}`
    : String(day);
  const withYear = parts.year ? `${base}, ${date.getFullYear()}` : base;
  if (!parts.weekday) return withYear;
  const weekday = (parts.weekday === 'long' ? WEEKDAYS_LONG : WEEKDAYS_SHORT)[date.getDay()];
  return `${weekday}, ${withYear}`;
}

/** "2026-12-01" (sana ustunlari) -> "01.12.2026". Bo'sh qiymatga "—" qaytaradi. */
export function formatIsoDate(value: string | null | undefined): string {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : '—';
}

const pad2 = (n: number) => String(n).padStart(2, '0');
/** Mahalliy vaqt bilan "29.12.2026". */
export const dmy = (date: Date) => `${pad2(date.getDate())}.${pad2(date.getMonth() + 1)}.${date.getFullYear()}`;
/** Mahalliy vaqt bilan "14:05" (24 soatlik). */
export const hm = (date: Date) => `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
/** "29.12.2026 14:05". */
export const dmyHm = (date: Date) => `${dmy(date)} ${hm(date)}`;
/** "dekabr 2026". */
export const monthYear = (year: number, month: number) => `${MONTHS_LONG[month - 1]} ${year}`;
