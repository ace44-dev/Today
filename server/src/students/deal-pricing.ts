/**
 * Suhbatda kelishilgan narx hisobi (moliyachi). Oylik narx chegirmadan keyin aniqlanadi; bitta dars narxi
 * oylik narx / 12,5 (haftada 3 dars, oyiga o'rtacha 12,5). Oyning o'rtasida kelgan o'quvchi uchun birinchi oy
 * summasi = qolgan darslar soni × bitta dars narxi (oylik narxdan oshmaydi). Yakuniy summani moliyachi o'zi tanlaydi.
 */
export const LESSONS_PER_MONTH = 12.5;
export const MAX_PRICE = 100_000_000;
const ROUND_TO = 1000;

export type DiscountType = 'percent' | 'sum';
export type DealPricing = {
  price: number;
  discountType: DiscountType | null;
  discountValue: number;
  discount: number;
  monthly: number;
  perLesson: number;
  startDate: string;
  firstMonth: number;
};
export type FirstMonthQuote = { remaining: number; perLesson: number; suggested: number };

const isDate = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

/** Chegirma so'mda: foiz bo'lsa narxning shu ulushi (butun so'mgacha yaxlitlanadi). */
export function discountAmount(price: number, type: DiscountType | null, value: number): number {
  if (!type || !(value > 0)) return 0;
  return type === 'percent' ? Math.round((price * value) / 100) : Math.round(value);
}

export function perLessonPrice(monthly: number): number {
  return monthly / LESSONS_PER_MONTH;
}

/** Boshlanish sanasidan oy oxirigacha hafta kunlari (0 = yakshanba ... 6 = shanba) bo'yicha qolgan darslar. */
export function lessonsLeftInMonth(startDate: string, weekdays: number[]): number {
  const [year, month, day] = startDate.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const days = new Set(weekdays);
  let left = 0;
  for (let d = day; d <= daysInMonth; d += 1) if (days.has(new Date(Date.UTC(year, month - 1, d)).getUTCDay())) left += 1;
  return left;
}

export function quoteFirstMonth(monthly: number, startDate: string, weekdays: number[]): FirstMonthQuote {
  const remaining = lessonsLeftInMonth(startDate, weekdays);
  const perLesson = perLessonPrice(monthly);
  const raw = Math.min(monthly, remaining * perLesson);
  return { remaining, perLesson, suggested: Math.round(raw / ROUND_TO) * ROUND_TO };
}

/** So'rovdagi kelishuv narxini tekshiradi; xato bo'lsa o'zbekcha xabar bilan `Error` tashlaydi. */
export function validatePricing(raw: {
  price?: unknown; discountType?: unknown; discountValue?: unknown; startDate?: unknown; firstMonth?: unknown;
}): DealPricing {
  const price = Number(raw.price);
  if (!Number.isInteger(price) || price <= 0 || price > MAX_PRICE) throw new Error('Oylik narxni kiriting (0 dan katta butun son).');
  const type = raw.discountType === undefined || raw.discountType === null || raw.discountType === '' ? null : raw.discountType;
  if (type !== null && type !== 'percent' && type !== 'sum') throw new Error('Chegirma turi foiz yoki so‘m bo‘lishi kerak.');
  const value = type === null ? 0 : Number(raw.discountValue ?? 0);
  if (!Number.isFinite(value) || value < 0) throw new Error('Chegirma manfiy bo‘lmasin.');
  if (type === 'percent' && value > 100) throw new Error('Chegirma 100% dan oshmasin.');
  if (type === 'sum' && value > price) throw new Error('Chegirma oylik narxdan oshmasin.');
  const discountType: DiscountType | null = value > 0 ? (type as DiscountType) : null;
  const discount = discountAmount(price, discountType, value);
  const monthly = price - discount;
  if (monthly <= 0) throw new Error('Chegirmadan keyingi narx 0 dan katta bo‘lishi kerak.');
  if (!isDate(raw.startDate)) throw new Error('Dars boshlanadigan sanani kiriting.');
  const firstMonth = Number(raw.firstMonth);
  if (!Number.isInteger(firstMonth) || firstMonth < 0 || firstMonth > monthly) {
    throw new Error(`Birinchi oy summasi 0 dan yakuniy oylik narxgacha (${monthly}) bo‘lishi kerak.`);
  }
  return { price, discountType, discountValue: discountType ? value : 0, discount, monthly, perLesson: perLessonPrice(monthly), startDate: raw.startDate, firstMonth };
}
