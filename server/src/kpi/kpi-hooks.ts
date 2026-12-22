import { Logger } from '@nestjs/common';

/**
 * Moliya modullari KPI modulini bevosita import qilmasdan (aylanma bog'liqlikdan qochish uchun) moliyachi plan KPI'sini
 * darhol qayta hisoblatadi. KpiService ishga tushganda o'zini shu yerga ulaydi.
 */
export type PlanSettleOptions = { userId?: number; filialId?: number };
type Settler = (options?: PlanSettleOptions) => Promise<void>;

const logger = new Logger('KpiPlan');
let settler: Settler | null = null;

export const registerPlanSettler = (fn: Settler | null) => {
  settler = fn;
};

/** Xato bo'lsa asosiy ish to'xtamasin: KPI keyingi navbatdagi hisobda tuzaladi. */
export async function settlePlanNow(options?: PlanSettleOptions): Promise<void> {
  if (!settler) return;
  try {
    await settler(options);
  } catch (error) {
    /* 30 daqiqalik taymer qayta hisoblaydi */
    logger.warn(`Plan KPI qayta hisoblanmadi: ${error instanceof Error ? error.message : error}`);
  }
}
