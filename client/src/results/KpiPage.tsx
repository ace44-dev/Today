import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ChevronDown, Gauge, TrendingDown, TrendingUp } from 'lucide-react';
import { getMyKpiHistory, getMyKpiRules, type KpiHistoryItem, type MyKpi } from '../services/kpiApi';
import { currentPeriod, num, PARTS, periodLabel, signed, sum, type MonthKpi } from './kpiFormat';
import { formatUzDate } from '../services/dates';

type Rule = { key: string; label: string; amount: number; levels: { label: string; amount: number }[]; kind?: string; currency?: 'UZS' | 'USD' };

const dayLabel = (iso: string | null) => (iso ? formatUzDate(new Date(iso), { month: 'long', weekday: 'short' }) : 'Sanasiz');
const timeLabel = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Tashkent' }) : '');
const dayKey = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Tashkent' }) : '—');

const amountOf = (rule: Rule) => {
  if (rule.kind === 'plan') return `${rule.currency === 'USD' ? `${num(rule.amount)} $` : sum(rule.amount)} / oy`;
  if (rule.levels.length === 0) return sum(rule.amount);
  const values = rule.levels.map((level) => level.amount);
  const low = Math.min(...values); const high = Math.max(...values);
  return low === high ? sum(low) : `${num(low)} – ${sum(high)}`;
};
/** "Natija: IELTS" → guruh "Natija", nom "IELTS". */
const groupRules = (list: Rule[]) => {
  const groups = new Map<string, { rule: Rule; name: string }[]>();
  for (const rule of list) {
    const at = rule.label.indexOf(':');
    const group = at > 0 ? rule.label.slice(0, at).trim() : 'Boşqa işlar';
    groups.set(group, [...(groups.get(group) ?? []), { rule, name: at > 0 ? rule.label.slice(at + 1).trim() : rule.label }]);
  }
  return [...groups.entries()];
};

/** To'liq KPI sahifasi: oy tanlash, manbalar bo'yicha taqsimot, kunlar bo'yicha tarix va qaysi ish uchun qancha. */
export default function KpiPage({ data, onClose }: { data: MyKpi | null; onClose: () => void }) {
  const now = currentPeriod();
  const months = useMemo(() => {
    const list = [...(data?.months ?? [])];
    if (!list.some((item) => item.period === now)) list.unshift({ period: now, resultsAmount: 0, eventsAmount: 0, attendanceAmount: 0, ledgerAmount: 0, tasksAmount: 0, penaltyAmount: 0, kpiAmount: 0, total: 0 });
    return list.sort((a, b) => b.period.localeCompare(a.period));
  }, [data, now]);
  const [period, setPeriod] = useState(now);
  const [history, setHistory] = useState<KpiHistoryItem[] | null>(null);
  const [rules, setRules] = useState<Rule[]>([]);
  const [rulesOpen, setRulesOpen] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; };
  }, [onClose]);

  useEffect(() => { getMyKpiRules().then(setRules).catch(() => setRules([])); }, []);
  useEffect(() => {
    let alive = true;
    setHistory(null);
    getMyKpiHistory(period).then((rows) => { if (alive) setHistory(rows); }).catch(() => { if (alive) setHistory([]); });
    return () => { alive = false; };
  }, [period]);

  const month: MonthKpi | undefined = months.find((item) => item.period === period);
  const index = months.findIndex((item) => item.period === period);
  const previous = months[index + 1];
  const total = month?.kpiAmount ?? 0;
  const diff = previous && previous.kpiAmount !== 0 ? Math.round(((total - previous.kpiAmount) / Math.abs(previous.kpiAmount)) * 100) : null;
  const parts = month ? PARTS.map((part) => ({ ...part, value: month[part.key] as number })).filter((part) => part.value !== 0) : [];
  const positive = parts.filter((part) => part.value > 0);
  const positiveTotal = positive.reduce((acc, part) => acc + part.value, 0);
  const maxMonth = Math.max(1, ...months.map((item) => Math.abs(item.kpiAmount)));

  const days = useMemo(() => {
    const map = new Map<string, { label: string; rows: KpiHistoryItem[] }>();
    for (const row of history ?? []) {
      const key = dayKey(row.at);
      map.set(key, { label: dayLabel(row.at), rows: [...(map.get(key)?.rows ?? []), row] });
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [history]);

  return (
    <div className="fixed inset-0 z-[80] overflow-y-auto bg-[#f3f6fb] text-[#0f1b33]" role="dialog" aria-modal="true" aria-label="KPI">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
          <button type="button" onClick={onClose} className="inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-semibold hover:bg-slate-100"><ArrowLeft size={16} /> Orqaga</button>
          <h1 className="flex items-center gap-2 text-lg font-bold"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#e3f6ec] text-[#168457]"><Gauge size={19} /></span> Mening KPI’im</h1>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="text-sm font-semibold uppercase tracking-wide text-slate-500">{periodLabel(period)}{period === now ? ' · şu oy' : ''}</div>
            <div className="mt-2 flex flex-wrap items-end gap-x-4 gap-y-2">
              {total > 0 && <span className="mb-3 h-3 w-3 rounded-full bg-emerald-500" aria-hidden="true" />}
              <div className={`text-5xl font-extrabold tabular-nums tracking-tight sm:text-6xl ${total < 0 ? 'text-red-600' : total === 0 ? 'text-slate-300' : 'text-[#0f1b33]'}`}>{sum(total)}</div>
              {diff !== null && (
                <span className={`mb-2 inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-bold ${diff >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                  {diff >= 0 ? <TrendingUp size={15} /> : <TrendingDown size={15} />} {diff >= 0 ? '+' : ''}{diff}% <span className="font-medium text-slate-500">{periodLabel(previous.period).split(' ')[0]}ga nisbatan</span>
                </span>
              )}
            </div>

            {positiveTotal > 0 && (
              <>
                <div className="mt-6 flex h-3 overflow-hidden rounded-full bg-slate-100" role="img" aria-label="KPI manbalar bo'yicha">
                  {positive.map((part) => <span key={part.key} className={part.bar} style={{ width: `${(part.value / positiveTotal) * 100}%` }} title={`${part.label}: ${sum(part.value)}`} />)}
                </div>
                <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                  {parts.map((part) => (
                    <li key={part.key} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-2.5 text-sm">
                      <span className="flex items-center gap-2 text-slate-600"><i className={`h-2.5 w-2.5 rounded-full ${part.bar}`} />{part.label}</span>
                      <b className={`tabular-nums ${part.value < 0 ? 'text-red-600' : 'text-[#0f1b33]'}`}>{signed(part.value)}</b>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {month?.cancelled && <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{month.cancelReason || "Saqlab qolish 90% dan kam bölgani uçun bu oy KPI’si bekor qilindi."}</p>}
            {total === 0 && positiveTotal === 0 && <p className="mt-4 text-sm text-slate-500">Bu oyda KPI yozilmagan.</p>}
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <h2 className="text-lg font-bold">Tarix</h2>
            <p className="text-sm text-slate-500">{periodLabel(period)} oyida yozilgan KPI’lar, yangilari tepada.</p>
            {history === null ? <p className="py-10 text-center text-sm text-slate-400">Yuklanmoqda…</p> : days.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-400">Bu oyda hali yozuv yöq.</p>
            ) : (
              <div className="mt-5 space-y-6">
                {days.map(([key, day]) => (
                  <div key={key}>
                    <div className="mb-2 flex items-center justify-between text-xs font-bold uppercase tracking-wide text-slate-400">
                      <span>{day.label}</span><span>{signed(day.rows.reduce((acc, row) => acc + row.amount, 0))}</span>
                    </div>
                    <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-100">
                      {day.rows.map((row, i) => (
                        <li key={`${row.entryId ?? 'x'}-${i}`} className="flex items-center gap-4 px-4 py-3">
                          <span className="w-12 shrink-0 text-xs tabular-nums text-slate-400">{timeLabel(row.at)}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-slate-800">{row.source}</span>
                            {row.detail && <span className="block truncate text-xs text-slate-500" title={row.detail}>{row.detail}</span>}
                          </span>
                          <b className={`shrink-0 text-sm tabular-nums ${row.amount < 0 || row.penalty ? 'text-red-600' : 'text-emerald-700'}`}>{signed(row.amount)}</b>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500">Oylar</h2>
            <ul className="space-y-1.5">
              {months.map((item) => (
                <li key={item.period}>
                  <button type="button" onClick={() => setPeriod(item.period)} aria-pressed={item.period === period}
                    className={`w-full rounded-2xl border px-4 py-3 text-left transition ${item.period === period ? 'border-[#0f1b33] bg-[#0f1b33] text-white' : 'border-transparent hover:bg-slate-50'}`}>
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="font-semibold capitalize">{periodLabel(item.period)}</span>
                      <b className={`tabular-nums ${item.period === period ? 'text-white' : item.kpiAmount < 0 ? 'text-red-600' : item.kpiAmount === 0 ? 'text-slate-300' : 'text-[#0f1b33]'}`}>{sum(item.kpiAmount)}</b>
                    </div>
                    <div className={`mt-2 h-1.5 overflow-hidden rounded-full ${item.period === period ? 'bg-white/20' : 'bg-slate-100'}`}><div className={`h-full rounded-full ${item.kpiAmount < 0 ? 'bg-red-400' : 'bg-emerald-400'}`} style={{ width: `${(Math.abs(item.kpiAmount) / maxMonth) * 100}%` }} /></div>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          {rules.length > 0 && (
            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <button type="button" onClick={() => setRulesOpen((value) => !value)} aria-expanded={rulesOpen} className="flex w-full items-center justify-between text-left">
                <span className="text-sm font-bold uppercase tracking-wide text-slate-500">Qaysi iş uçun qança</span>
                <ChevronDown size={16} className={`text-slate-400 transition ${rulesOpen ? 'rotate-180' : ''}`} />
              </button>
              {rulesOpen && (
                <div className="mt-4 space-y-4">
                  {groupRules(rules).map(([group, items]) => (
                    <div key={group}>
                      <div className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-400">{group}</div>
                      <ul className="divide-y divide-slate-100 text-sm">
                        {items.map(({ rule, name }) => <li key={rule.key} className="flex items-center justify-between gap-3 py-2"><span className="min-w-0 truncate text-slate-600" title={name}>{name}</span><b className="shrink-0 text-emerald-700">{amountOf(rule)}</b></li>)}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </aside>
      </main>
    </div>
  );
}
