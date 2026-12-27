/**
 * Menejerning o'quvchilarni saqlab qolishi (retention) bo'yicha KPI qoidalari.
 *
 * Oy boshida menejer guruhlarida bo'lgan o'quvchilar "jami" sanaladi. Ulardan:
 *  - ketgan — oy ichida guruhdan chiqarilgan (boshqa guruhga o'tganlar sanalmaydi);
 *  - saqlanib qolgan — guruhda qolgan va kamida 2 oylik kurs pulini hamda har oyning oxirigacha barcha oylik to'lovlarni to'lagan;
 *  - to'lamagan — guruhda qolgan, lekin to'lovi yetarli emas (saqlanib qolgan deb sanalmaydi).
 * Saqlanib qolganlar ulushi 80% va undan yuqori bo'lsa, oy yopilganda menejerga shu oyda guruhlariga tushgan
 * to'lovlarning 0,5% i KPI bo'lib yoziladi (superadmin keyin o'zgartira oladi); kam bo'lsa oyning KPI'si bekor bo'ladi.
 * Bosh menejer: filialdagi menejerlar o'rtacha foizi 80% dan kam bo'lmasa, ular to'lovlari jamining 0,5% i.
 */
export const RETENTION_THRESHOLD = 80;
/** Saqlab qolish KPI'si: to'lovlar summasidan ulush. */
export const RETENTION_RATE = 0.005;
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
export function retentionPassed(percent: number | null, threshold = RETENTION_THRESHOLD): boolean {
  return percent !== null && percent >= threshold;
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

/** Menejer KPI'si: shart bajarilsa oydagi to'lovlarning 0,5% i, aks holda 0. */
export function retentionAward(paidTotal: number, passed: boolean, rate = RETENTION_RATE): number {
  return passed && paidTotal > 0 ? Math.round(paidTotal * rate) : 0;
}

/** Bosh menejer KPI'si: menejerlar o'rtacha foizi (ma'lumoti bo'lmaganlar sanalmaydi) chegaradan kam bo'lmasa, jami to'lovlarning 0,5% i. */
export function headManagerAward(rows: { percent: number | null; paidTotal: number }[], cfg: { threshold: number; rate: number } = { threshold: RETENTION_THRESHOLD, rate: RETENTION_RATE }): number {
  const known = rows.filter((row) => row.percent !== null);
  if (!known.length) return 0;
  const average = known.reduce((sum, row) => sum + (row.percent as number), 0) / known.length;
  const paid = rows.reduce((sum, row) => sum + row.paidTotal, 0);
  return retentionAward(paid, retentionPassed(average, cfg.threshold), cfg.rate);
}

/** Oy yopilgan bo'lib, shart bajarilmagan bo'lsa — menejerning shu oydagi KPI'si bekor qilinadi. */
export function isKpiCancelled(row: { closed: boolean; total: number; passed: boolean }): boolean {
  return row.closed && row.total > 0 && !row.passed;
}

/** Yoshulli sozlaydigan qiymatlar (settings jadvalida). */
export interface RetentionConfig {
  /** Saqlab qolish shu foizdan kam bo'lmasa bonus beriladi. */
  threshold: number;
  /** Bonus: oydagi to'lovlarning shuncha foizi (0,5 = 0,5 %). */
  ratePct: number;
  /** O'tgan oy natijasi keyingi oyning shu sanasida yopiladi (kech to'lovlar ham sanalsin). */
  settleDay: number;
}
export const DEFAULT_RETENTION_CONFIG: RetentionConfig = { threshold: RETENTION_THRESHOLD, ratePct: RETENTION_RATE * 100, settleDay: 10 };

/** Saqlangan qiymatlarni tekshiradi: noto'g'risi o'rniga standart qiymat. */
export function normalizeRetentionConfig(raw: Partial<Record<keyof RetentionConfig, unknown>>): RetentionConfig {
  const num = (v: unknown, min: number, max: number, fallback: number) => {
    const n = Number(v);
    return v !== undefined && v !== null && v !== '' && Number.isFinite(n) && n >= min && n <= max ? n : fallback;
  };
  const d = DEFAULT_RETENTION_CONFIG;
  return {
    threshold: num(raw.threshold, 1, 100, d.threshold),
    ratePct: num(raw.ratePct, 0, 10, d.ratePct),
    settleDay: Math.round(num(raw.settleDay, 1, 28, d.settleDay)),
  };
}

/**
 * Oy natijasini yopish vaqti keldimi: joriy oy hech qachon; o'tgan oy — keyingi oyning `settleDay` sanasidan;
 * undan oldingilari — darrov. `today` — `YYYY-MM-DD` (Toshkent).
 */
export function periodDue(period: string, today: string, settleDay: number): boolean {
  const current = today.slice(0, 7);
  if (period >= current) return false;
  if (period < previousPeriod(current)) return true;
  return Number(today.slice(8, 10)) >= settleDay;
}

/** Oldingi oy (`YYYY-MM`). */
export function previousPeriod(period: string): string {
  const [year, month] = period.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 2, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}
