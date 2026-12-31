import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { AlertTriangle, PartyPopper, Target } from 'lucide-react';
import { getMonthPlan, type MonthPlan } from '../services/academicApi';
import { getUserRole } from '../services/auth';
import { PLAN_EVENT, planColors, planNote } from '../admin/planText';

const REFRESH_MS = 60_000;

/**
 * Moliyachi topbarining o'rtasidagi reja paneli: foiz, KPI va keyingi qadam bitta qatorda,
 * ostida minimal chegara belgisi bilan progress. Moliyachi kirishi bilan rejani ko'radi.
 */
export default function PlanPill() {
  const enabled = getUserRole() === 'accountant' || getUserRole() === 'chief_accountant';
  const [data, setData] = useState<MonthPlan | null>(null);

  const load = useCallback(() => {
    getMonthPlan().then(setData).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    load();
    const timer = window.setInterval(load, REFRESH_MS);
    const onPlan = (event: Event) => { const next = (event as CustomEvent<MonthPlan>).detail; if (next) setData(next); };
    window.addEventListener('focus', load);
    window.addEventListener(PLAN_EVENT, onPlan);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', load); window.removeEventListener(PLAN_EVENT, onPlan); };
  }, [enabled, load]);

  if (!enabled || !data || data.plan <= 0) return null;
  const note = planNote(data);
  const width = Math.min(100, Math.max(0, data.percent));
  const Icon = note.tone === 'warn' ? AlertTriangle : note.tone === 'done' ? PartyPopper : Target;

  return (
    <div className={`mg-plan-banner is-${note.tone} is-hue`} style={planColors(data) as CSSProperties} title={note.text} role={note.tone === 'warn' ? 'status' : undefined}>
      <span className="mg-plan-text"><Icon size={16} aria-hidden="true" /><span>{note.text}</span></span>
      <span className="mg-plan-bar" aria-hidden="true">
        <i style={{ width: `${width}%` }} />
        {data.minPercent > 0 && <b style={{ left: `${Math.min(100, data.minPercent)}%` }} />}
      </span>
    </div>
  );
}
