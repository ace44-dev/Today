import type { MonthPlan } from '../services/academicApi';
import { uzNum } from '../lib/num';

/** Foiz: bitta kasr xonasi, butun bo'lsa kasrsiz (82,5 → "82.5", 80,0 → "80"). */
export const pct = (value: number): string => String(Math.round(value * 10) / 10);

const num = (value: number) => uzNum.format(Math.round(value));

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
  const percent = pct(data.percent);
  // Bosh moliyachi: foiz — moliyachilar o'rtachasi, KPI shundan.
  if (data.percentKind === 'average') {
    const head = `Moliyaçilar örtaça ${percent} %`;
    if (data.kpiMax <= 0) return { tone: 'muted', text: `${head} · KPI summasi hali belgilanmagan` };
    if (data.percent >= 100) return { tone: 'done', text: `${head} · KPI ${kpiMoney(data, data.kpiMax)} töliq sizniki` };
    if (data.minPercent > 0 && data.percent < data.minPercent) {
      return { tone: 'warn', text: `${head} · KPI ${data.minPercent} % dan boşlanadi: yana ${pct(data.minPercent - data.percent)} % kerak` };
    }
    return { tone: 'ok', text: `${head} · KPI ${kpiMoney(data, data.kpiNow)} / ${kpiMoney(data, data.kpiMax)} · har 1 % +${kpiMoney(data, kpiPerPercent(data))}` };
  }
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

/**
 * Reja rangi (HSL hue): chegaradan uzoq bo'lsa qizil (0), yaqinlashgan sari sariq (~45),
 * chegaradan o'tgach yashil (95) va 100 % ga yetgan sari to'qroq yashil (140).
 */
export function planHue(data: MonthPlan): number {
  const target = data.minPercent > 0 ? Math.min(100, data.minPercent) : 100;
  if (data.percent < target) return Math.round(Math.max(0, Math.min(1, data.percent / target)) ** 2 * 48);
  const above = target >= 100 ? 1 : Math.min(1, (data.percent - target) / (100 - target));
  return Math.round(95 + above * 45);
}

/** Reja paneli uchun CSS ranglari (fon, chegara, matn, chiziq). */
export function planColors(data: MonthPlan): Record<string, string> {
  const h = planHue(data);
  return { '--plan-bg': `hsl(${h} 90% 96%)`, '--plan-border': `hsl(${h} 70% 78%)`, '--plan-ink': `hsl(${h} 75% 22%)`, '--plan-bar': `hsl(${h} 72% 42%)` };
}
