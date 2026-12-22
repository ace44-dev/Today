/** Moliyachi oylik plan KPI'si: belgilangan summa plan bajarilishiga qarab kamayib boradi (0 % = 0, 100 % = to'liq). */

export interface PlanRule {
  amount: number;
  currency: string;
  usdRate: number;
  graceDays: number;
}

/** Qoidadagi summa so'mda (dollar bo'lsa kursga ko'paytiriladi). */
export function fixedPlanAmount(rule: Pick<PlanRule, 'amount' | 'currency' | 'usdRate'>): number {
  const factor = rule.currency === 'USD' ? Math.max(0, rule.usdRate) : 1;
  return Math.max(0, Math.round(rule.amount * factor));
}

/** Plan foiziga mos KPI (so'm): foiz 0 dan 100 gacha cheklanadi, 100 dan oshganda ortiqcha berilmaydi. */
export function planKpiAmount(fixed: number, percent: number): number {
  if (!Number.isFinite(percent) || fixed <= 0) return 0;
  return Math.round((fixed * Math.min(100, Math.max(0, percent))) / 100);
}

/**
 * Hisobi hali ochiq oylar: joriy oy va, agar oy boshidan `graceDays` kun o'tmagan bo'lsa, o'tgan oy
 * (o'tgan oyning qolgan to'lovi shu kunlarda yig'ilsa, qolgan KPI ham olinadi).
 */
export function openPlanPeriods(today: string, graceDays: number): string[] {
  const [year, month, day] = today.split('-').map(Number);
  const current = `${year}-${String(month).padStart(2, '0')}`;
  if (graceDays <= 0 || day > graceDays) return [current];
  const prev = month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, '0')}`;
  return [prev, current];
}
