/** KPI daftarida moliyachining reja mukofoti shu qoida kaliti bilan yoziladi. */
export const FINANCE_PLAN_RULE = 'finance_plan';

export type PlanStats = { pct: number; bonusAmount: number; remaining: number };

/**
 * Moliyachining oylik rejasi hisobi:
 * foiz = yig'ilgan / reja × 100 (reja 0 bo'lsa 0), mukofot = mukofot summasi × foiz / 100 (so'mga yaxlitlanadi),
 * qoldiq = max(0, reja − yig'ilgan). Foiz 100 dan oshsa, mukofot ham shunga mos oshadi (yuqori chegara yo'q).
 */
export function planStats(input: { plan: number; bonus: number; collected: number }): PlanStats {
  const plan = Math.max(0, Number(input.plan) || 0);
  const bonus = Math.max(0, Number(input.bonus) || 0);
  const collected = Math.max(0, Number(input.collected) || 0);
  const pct = plan > 0 ? (collected / plan) * 100 : 0;
  return {
    pct,
    bonusAmount: Math.round(bonus * (pct / 100)),
    remaining: Math.max(0, plan - collected),
  };
}

export const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
