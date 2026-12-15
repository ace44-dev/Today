import { useEffect, useState } from 'react';
import { Gauge } from 'lucide-react';
import { getMyKpi, getMyKpiRules, type MyKpi } from '../services/kpiApi';

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const periodLabel = (period: string) => { const [year, month] = period.split('-'); return `${MONTHS[Number(month) - 1]} ${year}`; };
const sum = (value: number) => `${new Intl.NumberFormat('uz-UZ').format(value)} so‘m`;
const partsOf = (item: MyKpi['months'][number]) =>
  ([['natijalar', item.resultsAmount], ['tadbirlar', item.eventsAmount], ['davomat', item.attendanceAmount], ['anketa va varaq', item.ledgerAmount], ['vazifalar', item.tasksAmount], ['olib qo‘yilgan', item.penaltyAmount]] as [string, number][])
    .filter(([, value]) => value !== 0)
    .map(([label, value]) => `${label} ${sum(value)}`);

/** Xodimning oylik maoshi, ishlari uchun KPI va jami olinadigan summa. Barcha KPI rollari uchun umumiy. */
export default function MyKpiCard() {
  const [data, setData] = useState<MyKpi | null>(null);
  const [rules, setRules] = useState<{ key: string; label: string; amount: number; levels: { label: string; amount: number }[] }[]>([]);

  useEffect(() => {
    getMyKpi().then(setData).catch(() => setData(null));
    getMyKpiRules().then(setRules).catch(() => setRules([]));
  }, []);

  if (!data) return null;
  const { months, monthlySalary } = data;
  return (
    <section aria-label="Oylik va KPI" className="my-4 rounded-2xl border border-gray-200 bg-white p-5 text-gray-900 shadow-sm">
      <h3 className="flex items-center gap-2 text-base font-bold"><Gauge size={18} /> Oylik va KPI</h3>
      <p className="mt-1 text-sm text-gray-500">Oylik: <b className="text-gray-900">{sum(monthlySalary)}</b>. KPI ish to‘liq bajarilganda oyligingizga qo‘shiladi.</p>
      {rules.length > 0 && (
        <div className="mt-3">
          <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">Qaysi ish uchun qancha KPI</div>
          <ul className="mt-1.5 flex flex-wrap gap-2">
            {rules.map((rule) => <li key={rule.key} className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm">{rule.label}: <b className="text-green-700">{rule.levels.length > 0 ? `${sum(Math.min(...rule.levels.map((level) => level.amount)))} – ${sum(Math.max(...rule.levels.map((level) => level.amount)))} (daraja bo‘yicha)` : sum(rule.amount)}</b></li>)}
          </ul>
        </div>
      )}
      {months.length === 0 ? <p className="mt-2 text-sm text-gray-500">Hali KPI yozilmagan.</p> : (
        <ul className="mt-3 grid gap-3">
          {months.map((item) => (
            <li key={item.period} className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-sm">
              <div className="flex flex-wrap items-center gap-3">
                <b className="min-w-32">{periodLabel(item.period)}</b>
                <span className="ml-auto font-bold">{sum(item.total)}</span>
              </div>
              <div className="mt-1 text-gray-500">
                Oylik {sum(monthlySalary)} + KPI <b className="text-green-700">{sum(item.kpiAmount)}</b>
                {partsOf(item).length > 0 && <span> ({partsOf(item).join(', ')})</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
