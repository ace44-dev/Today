/** Moliyachi oylik plan KPI'si: chegaradan 100 % gacha 0 dan to'liq summagacha o'sadi, 100 % dan oshmaydi. */

export interface PlanRule {
  amount: number;
  currency: string;
  usdRate: number;
  graceDays: number;
  /** Reja kamida shu foiz yig'ilmasa KPI berilmaydi (0 = chegara yo'q). */
  minPercent: number;
}

/** Qoidadagi summa so'mda (dollar bo'lsa kursga ko'paytiriladi). */
export function fixedPlanAmount(rule: Pick<PlanRule, 'amount' | 'currency' | 'usdRate'>): number {
  const factor = rule.currency === 'USD' ? Math.max(0, rule.usdRate) : 1;
  return Math.max(0, Math.round(rule.amount * factor));
}

/**
 * Plan KPI: chegaradan (minPercent) past bo'lsa 0; chegarada 0 dan boshlanib, 100 % da to'liq summa (chiziqli).
 * Masalan chegara 80 %, KPI 1 500 000: 80 % → 0, 90 % → 750 000, 100 % → 1 500 000. Chegara 0 bo'lsa oddiy foiz.
 */
export function planKpiAmount(fixed: number, percent: number, minPercent = 0): number {
  if (!Number.isFinite(percent) || fixed <= 0) return 0;
  const min = Math.min(99, Math.max(0, minPercent));
  const p = Math.min(100, Math.max(0, percent));
  if (p < min) return 0;
  return Math.round((fixed * (p - min)) / (100 - min));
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

/** Bosh moliyachi plan foizi: moliyachilar foizlarining o'rtachasi (har biri 0–100 oralig'ida). Moliyachi bo'lmasa 0. */
export function averagePercent(percents: number[]): number {
  const list = percents.filter(Number.isFinite).map((p) => Math.min(100, Math.max(0, p)));
  return list.length ? list.reduce((sum, p) => sum + p, 0) / list.length : 0;
}
