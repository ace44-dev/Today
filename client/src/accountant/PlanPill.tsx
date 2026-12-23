import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Target } from 'lucide-react';
import { getMonthPlan, type MonthPlan } from '../services/academicApi';
import { getUserRole } from '../services/auth';

const REFRESH_MS = 60_000;
/** Oy tugashiga shuncha kun yoki kamroq qolsa va KPI chegarasiga yetilmagan bo'lsa ogohlantirish chiqadi. */
const WARN_DAYS_LEFT = 10;

function daysLeftInMonth(now = new Date()): number {
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return last - now.getDate();
}

/**
 * Moliyachi topbaridagi reja foizi. Oy oxiriga yaqin (10 kun qolganda) reja hali KPI chegarasiga yetmagan bo'lsa,
 * sariq "Ogohlantirish" ko'rinishiga o'tadi. Guruh biriktirilmagan bo'lsa ko'rinmaydi.
 */
export default function PlanPill() {
  const enabled = getUserRole() === 'accountant';
  const [data, setData] = useState<MonthPlan | null>(null);

  const load = useCallback(() => {
    getMonthPlan().then(setData).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    load();
    const timer = window.setInterval(load, REFRESH_MS);
    window.addEventListener('focus', load);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', load); };
  }, [enabled, load]);

  if (!enabled || !data || data.groups === 0 || data.plan <= 0) return null;

  const daysLeft = daysLeftInMonth();
  const below = data.minPercent > 0 && data.percent < data.minPercent;
  const warn = below && daysLeft <= WARN_DAYS_LEFT;
  const percent = data.percent.toFixed(1);
  const title = below
    ? `Reja ${percent} % bajarildi. KPI faqat ${data.minPercent} % dan keyin beriladi. Oy tugashiga ${daysLeft} kun qoldi.`
    : `Bu oyning rejasi ${percent} % bajarildi.`;
  const style = warn
    ? { color: '#92400e', background: '#fffbeb', borderColor: '#fcd34d' }
    : data.percent >= 100 || !below
      ? { color: '#166534', background: '#f0fdf4', borderColor: '#bbf7d0' }
      : undefined;

  return (
    <span className="mg-date" style={style} title={title} role={warn ? 'alert' : undefined}>
      {warn ? <AlertTriangle size={16} /> : <Target size={16} />}
      {warn ? `Ogohlantirish: ${percent} % / ${data.minPercent} %` : `Reja ${percent} %`}
    </span>
  );
}
