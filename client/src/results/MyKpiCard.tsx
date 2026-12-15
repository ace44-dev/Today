import { useEffect, useState } from 'react';
import { Gauge } from 'lucide-react';
import { getMyKpi, getMyKpiRules, type KpiRating, type MyKpi } from '../services/kpiApi';

const LABELS: Record<KpiRating, string> = { good: 'Yaxshi', average: 'O‘rtacha', bad: 'Yomon' };
const CHIP: Record<KpiRating, string> = { good: 'bg-green-100 text-green-700', average: 'bg-amber-100 text-amber-800', bad: 'bg-red-100 text-red-700' };
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const periodLabel = (period: string) => { const [year, month] = period.split('-'); return `${MONTHS[Number(month) - 1]} ${year}`; };
const sum = (value: number) => `${new Intl.NumberFormat('uz-UZ').format(value)} so‘m`;

/** Xodimning oylik maoshi, administrator qo'shgan KPI summasi va jami olinadigan summa. Barcha KPI rollari uchun umumiy. */
export default function MyKpiCard() {
  const [data, setData] = useState<MyKpi | null>(null);
  const [rules, setRules] = useState<{ key: string; label: string; amount: number; levels: { label: string; amount: number }[] }[]>([]);

  useEffect(() => {
    getMyKpi().then(setData).catch(() => setData(null));
    getMyKpiRules().then(setRules).catch(() => setRules([]));
  }, []);

  if (!data) return null;
  const { setting, ratings, baseSalary } = data;
  return (
    <section aria-label="Oylik va KPI" className="my-4 rounded-2xl border border-gray-200 bg-white p-5 text-gray-900 shadow-sm">
      <h3 className="flex items-center gap-2 text-base font-bold"><Gauge size={18} /> Oylik va KPI</h3>
      <p className="mt-1 text-sm text-gray-500">Asosiy oylik: <b className="text-gray-900">{sum(baseSalary)}</b>. Administrator KPI’si, natijalar va tadbirlar uchun KPI oyligingizga qo‘shiladi.</p>
      {rules.length > 0 && (
        <div className="mt-3">
          <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">Qaysi ish uchun qancha KPI</div>
          <ul className="mt-1.5 flex flex-wrap gap-2">
            {rules.map((rule) => <li key={rule.key} className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm">{rule.label}: <b className="text-green-700">{rule.levels.length > 0 ? `${sum(Math.min(...rule.levels.map((level) => level.amount)))} – ${sum(Math.max(...rule.levels.map((level) => level.amount)))} (daraja bo‘yicha)` : sum(rule.amount)}</b></li>)}
          </ul>
        </div>
      )}
      {setting && <p className="mt-1 text-sm text-gray-500">KPI: yaxshi — {sum(setting.goodAmount)}, o‘rtacha — {sum(setting.averageAmount)}, yomon — {sum(setting.badAmount)}.</p>}
      {setting?.duties && <p className="mt-2 whitespace-pre-line text-sm"><b>Vazifalaringiz:</b> {setting.duties}</p>}
      {ratings.length === 0 ? <p className="mt-2 text-sm text-gray-500">Hali baho qo‘yilmagan.</p> : (
        <ul className="mt-3 grid gap-3">
          {ratings.map((item) => (
            <li key={item.period} className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-sm">
              <div className="flex flex-wrap items-center gap-3">
                <b className="min-w-32">{periodLabel(item.period)}</b>
                {item.rating ? <span className={`rounded-full px-3 py-1 text-xs font-semibold ${CHIP[item.rating]}`}>{LABELS[item.rating]}</span> : <span className="text-xs text-gray-400">Baho qo‘yilmagan</span>}
                <span className="ml-auto font-bold">{sum(item.total)}</span>
              </div>
              <div className="mt-1 text-gray-500">
                Oylik {sum(item.baseSalary)} + KPI <b className="text-green-700">{sum(item.amount)}</b>
                {item.resultsAmount !== 0 && <> + natijalar <b className="text-green-700">{sum(item.resultsAmount)}</b></>}
                {item.eventsAmount !== 0 && <> + tadbirlar <b className="text-green-700">{sum(item.eventsAmount)}</b></>}
                {item.attendanceAmount !== 0 && <> + davomat olgani uchun <b className="text-green-700">{sum(item.attendanceAmount)}</b></>}
                {item.ledgerAmount !== 0 && <> + boshqa ishlar (anketa, varaq) <b className="text-green-700">{sum(item.ledgerAmount)}</b></>}
              </div>
              {item.note && <div className="mt-1 text-gray-500">{item.note}</div>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
