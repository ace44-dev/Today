/**
 * O'qituvchi ulushi va guruh to'lov holati hisobi (sof funksiyalar, SQL yo'q).
 * Ulush o'quvchi haqiqatda to'lagan puldan emas, kelishilgan oylik narxdan hisoblanadi.
 */
export const DEFAULT_TEACHER_SHARE = 40;

/** "2026-12" → oy raqami (yil*12 + oy), oylarni taqqoslash uchun. */
export function periodIndex(period: string): number {
  const [year, month] = period.split('-').map(Number);
  return year * 12 + (month - 1);
}

export const isPeriod = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

/**
 * `projectPeriod`: o'quvchi 2+6 ga o'tgan oy; undan keyingi oylarni oddiy kurs emas, loyiha hisoblaydi.
 * `projectEndPeriod`: loyihadan chiqib oddiy kursga qaytgan oy; shu oydan oddiy narx yana hisoblanadi.
 * `projectFromStart`: 2+6 ga guruhga qo'shilgan kunining o'zidan kirgan; qo'shilgan oyi ham oddiy kurs emas.
 */
export type FeeInput = { joinedPeriod: string; monthlyFee: number; firstMonthFee: number | null; projectPeriod?: string | null; projectEndPeriod?: string | null; projectFromStart?: boolean };

/**
 * Shu oyda o'quvchi uchun hisoblanadigan narx: qo'shilgan oydan oldin 0, qo'shilgan oyda
 * moliyachi kelishgan birinchi oy summasi (bo'lmasa to'liq narx), keyingi oylarda to'liq narx.
 */
export function feeForPeriod(input: FeeInput, period: string): number {
  const joined = periodIndex(input.joinedPeriod);
  const target = periodIndex(period);
  if (target < joined) return 0;
  if (input.projectPeriod && (input.projectFromStart || target > periodIndex(input.projectPeriod))
    && !(input.projectEndPeriod && target >= periodIndex(input.projectEndPeriod))) return 0;
  if (target === joined && input.firstMonthFee !== null) return input.firstMonthFee;
  return input.monthlyFee;
}

/** O'qituvchi ulushi so'mda (butun so'mga yaxlitlanadi). */
export const shareAmount = (fee: number, pct: number): number => Math.round((fee * pct) / 100);

export type PayStatus = 'paid' | 'partial' | 'unpaid';
export const payStatus = (paid: number, expected: number): PayStatus =>
  expected <= 0 || paid >= expected ? 'paid' : paid > 0 ? 'partial' : 'unpaid';

/**
 * Bir o'quvchining oy to'lovini uning guruhlariga bo'ladi. Guruhi ko'rsatilgan to'lov o'sha guruhga,
 * guruhsizlari esa tartib bo'yicha (avval qo'shilgan guruhdan) hali yopilmagan guruhlarga taqsimlanadi.
 */
export function allocatePayments(
  groups: { groupId: number; expected: number }[],
  payments: { groupId: number | null; amount: number }[],
): Map<number, number> {
  const paid = new Map<number, number>(groups.map((group) => [group.groupId, 0]));
  let loose = 0;
  for (const payment of payments) {
    if (payment.groupId !== null && paid.has(payment.groupId)) paid.set(payment.groupId, paid.get(payment.groupId)! + payment.amount);
    else loose += payment.amount;
  }
  for (const group of groups) {
    if (loose <= 0) break;
    const room = Math.max(group.expected - (paid.get(group.groupId) ?? 0), 0);
    const take = Math.min(room, loose);
    paid.set(group.groupId, (paid.get(group.groupId) ?? 0) + take);
    loose -= take;
  }
  // Ortib qolgan guruhsiz pul birinchi guruhga yoziladi (ortiqcha to'lov yo'qolmasin).
  if (loose > 0 && groups.length) paid.set(groups[0].groupId, (paid.get(groups[0].groupId) ?? 0) + loose);
  return paid;
}
