/**
 * Menejerning o'quvchilarni saqlab qolishi (retention) bo'yicha KPI qoidalari.
 *
 * Oy boshida menejer guruhlarida bo'lgan o'quvchilar "jami" sanaladi. Ulardan:
 *  - ketgan — oy ichida guruhdan chiqarilgan (boshqa guruhga o'tganlar sanalmaydi);
 *  - saqlanib qolgan — guruhda qolgan va kamida 2 oylik kurs pulini hamda har oyning oxirigacha barcha oylik to'lovlarni to'lagan;
 *  - to'lamagan — guruhda qolgan, lekin to'lovi yetarli emas (saqlanib qolgan deb sanalmaydi).
 * Saqlanib qolganlar ulushi 90% va undan yuqori bo'lsa, superadmin KPI belgilaydi; kam bo'lsa oyning KPI'si bekor bo'ladi.
 */
export const RETENTION_THRESHOLD = 90;
/** Funksiya ishga tushgan oy: undan oldingi oylar hisoblanmaydi va KPI'ga ta'sir qilmaydi. */
export const RETENTION_FIRST_PERIOD = '2026-12';
/** Kamida shuncha oylik kurs puli to'langan bo'lishi kerak. */
export const RETENTION_PREPAID_MONTHS = 2;

export type RetentionStatus = 'retained' | 'unpaid' | 'left';

export interface RetentionCounts {
  total: number;
  left: number;
  unpaid: number;
  retained: number;
}

/** Saqlanib qolganlar ulushi, foizda (bir kasrgacha). Jami 0 bo'lsa — null. */
export function retentionPercent(counts: RetentionCounts): number | null {
  if (counts.total <= 0) return null;
  return Math.round((counts.retained / counts.total) * 1000) / 10;
}

/** Shart bajarilganmi: ulush chegaradan kam bo'lmasa. Ma'lumot yo'q bo'lsa (null) — yo'q. */
export function retentionPassed(percent: number | null): boolean {
  return percent !== null && percent >= RETENTION_THRESHOLD;
}

/**
 * O'quvchi holati. `required` — shu oy oxirigacha (va kamida 2 oylik) to'lanishi kerak summa, `paid` — to'langan.
 * Guruhda qolmagan, lekin oydan keyin chiqarilgan o'quvchi (`stillEnrolled=false`, `leftInPeriod=false`) saqlanib qolgan sanaladi.
 */
export function classifyStudent(input: { leftInPeriod: boolean; stillEnrolled: boolean; required: number; paid: number }): RetentionStatus {
  if (input.leftInPeriod) return 'left';
  if (!input.stillEnrolled) return 'retained';
  return input.paid + 0.5 >= input.required ? 'retained' : 'unpaid';
}

/** Oy yopilgan bo'lib, shart bajarilmagan bo'lsa — menejerning shu oydagi KPI'si bekor qilinadi. */
export function isKpiCancelled(row: { closed: boolean; total: number; passed: boolean }): boolean {
  return row.closed && row.total > 0 && !row.passed;
}

/** Oldingi oy (`YYYY-MM`). */
export function previousPeriod(period: string): string {
  const [year, month] = period.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 2, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}
