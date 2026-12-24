import type { MonthPlan } from '../services/academicApi';

const num = (value: number) => new Intl.NumberFormat('uz-UZ').format(Math.round(value));

/** KPI summasini qoida valyutasida yozadi: dollar bo'lsa kurs bilan bo'linadi, aks holda so'm. */
export function kpiMoney(data: MonthPlan, som: number, withUnit = true): string {
  if (data.kpiCurrency === 'USD' && data.kpiUsdRate > 0) {
    const usd = som / data.kpiUsdRate;
    const text = new Intl.NumberFormat('en-US', { maximumFractionDigits: usd < 10 ? 2 : 0 }).format(usd);
    return withUnit ? `${text} $` : `$${text}`;
  }
  return withUnit ? `${num(som)} söm` : num(som);
}

/** Chegaradan keyingi har 1 % uchun KPI qo'shimchasi (chegara 80 % bo'lsa: KPI ÷ 20). */
export const kpiPerPercent = (data: MonthPlan) => Math.round(data.kpiMax / Math.max(1, 100 - Math.max(0, data.minPercent)));

export type PlanNote = { tone: 'muted' | 'warn' | 'ok' | 'done'; text: string };

/** Moliyachi uchun qisqa motivatsiya matni: reja foizi, KPI va keyingi qadam. */
export function planNote(data: MonthPlan): PlanNote {
  const percent = data.percent.toFixed(1);
  if (data.groups === 0) return { tone: 'muted', text: 'Sizga hali guruh biriktirilmagan' };
  if (data.kpiMax <= 0) return { tone: 'muted', text: `Reja ${percent} % · KPI summasi hali belgilanmagan` };
  if (data.percent >= 100) return { tone: 'done', text: `Reja bajarildi · KPI ${kpiMoney(data, data.kpiMax)} töliq sizniki` };
  if (data.minPercent > 0 && data.percent < data.minPercent) {
    const need = Math.max(0, Math.ceil((data.minPercent / 100) * data.plan - data.collected));
    return { tone: 'warn', text: `Reja ${percent} % · KPI ${data.minPercent} % dan boşlanadi: yana ${num(need)} söm yig‘ing` };
  }
  return { tone: 'ok', text: `Reja ${percent} % · KPI ${kpiMoney(data, data.kpiNow)} / ${kpiMoney(data, data.kpiMax)} · har 1 % +${kpiMoney(data, kpiPerPercent(data))}` };
}

/** Moliya sahifasi rejani yangilaganda topbar ham darhol yangilansin. */
export const PLAN_EVENT = 'month-plan:update';
