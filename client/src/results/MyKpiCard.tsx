import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Gauge } from 'lucide-react';
import { getMyKpi, getMyKpiRules, KPI_ROLES, type MyKpi } from '../services/kpiApi';
import { getAdminUser } from '../services/auth';
import { uzNum } from '../lib/num';

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const periodLabel = (period: string) => { const [year, month] = period.split('-'); return `${MONTHS[Number(month) - 1]} ${year}`; };
const num = (value: number) => uzNum.format(value);
const sum = (value: number) => `${num(value)} söm`;
const partsOf = (item: MyKpi['months'][number]) =>
  ([['natijalar', item.resultsAmount], ['tadbirlar', item.eventsAmount], ['davomat', item.attendanceAmount], ['anketa va varaq', item.ledgerAmount], ['vazifalar', item.tasksAmount], ['olib qöyilgan', item.penaltyAmount]] as [string, number][])
    .filter(([, value]) => value !== 0);

type Rule = { key: string; label: string; amount: number; levels: { label: string; amount: number }[]; kind?: string; currency?: 'UZS' | 'USD' };
const RULES_SHOWN = 8;
const MONTHS_SHOWN = 3;
const amountOf = (rule: Rule) => {
  if (rule.kind === 'plan') return { text: rule.currency === 'USD' ? `${num(rule.amount)} $` : sum(rule.amount), hint: 'oyiga, plan foiziga qarab' };
  if (rule.levels.length === 0) return { text: sum(rule.amount), hint: '' };
  const values = rule.levels.map((level) => level.amount);
  const low = Math.min(...values);
  const high = Math.max(...values);
  return { text: low === high ? sum(low) : `${num(low)} – ${sum(high)}`, hint: 'daraja böyiça' };
};
/** "Natija: IELTS" → guruh "Natija", nom "IELTS". Ikki nuqtasiz ishlar "Boshqa ishlar" guruhiga tushadi. */
const groupRules = (list: Rule[]) => {
  const groups = new Map<string, { rule: Rule; name: string }[]>();
  for (const rule of list) {
    const at = rule.label.indexOf(':');
    const group = at > 0 ? rule.label.slice(0, at).trim() : 'Boşqa işlar';
    const name = at > 0 ? rule.label.slice(at + 1).trim() : rule.label;
    groups.set(group, [...(groups.get(group) ?? []), { rule, name }]);
  }
  return [...groups.entries()];
};

/** Xodimning ishlari uchun KPI (oylik bu yerda ko'rsatilmaydi). Barcha KPI rollari uchun umumiy. */
export default function MyKpiCard() {
  const [data, setData] = useState<MyKpi | null>(null);
  const [rules, setRules] = useState<Rule[]>([]);
  const [allRules, setAllRules] = useState(false);
  const [allMonths, setAllMonths] = useState(false);

  useEffect(() => {
    // Superadmin kabi KPI olmaydigan rollarda server 403 qaytaradi: so'rov yubormaymiz.
    const role = getAdminUser()?.role;
    if (!role || !KPI_ROLES.includes(role)) return;
    getMyKpi().then(setData).catch(() => setData(null));
    getMyKpiRules().then(setRules).catch(() => setRules([]));
  }, []);

  const thisMonth = useMemo(() => {
    const now = new Date();
    const period = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return { period, item: data?.months.find((month) => month.period === period) };
  }, [data]);

  if (!data) return null;
  const { months } = data;
  const monthKpi = thisMonth.item?.kpiAmount ?? 0;
  const shownRules = allRules ? rules : rules.slice(0, RULES_SHOWN);
  const shownMonths = allMonths ? months : months.slice(0, MONTHS_SHOWN);

  return (
    <section aria-label="KPI" className="my-4 rounded-2xl border border-gray-200 bg-white p-5 text-gray-900 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold"><Gauge size={18} /> KPI</h3>
          <p className="mt-0.5 text-sm text-gray-500">Iş töliq (100%) bajarilganda yoziladi.</p>
        </div>
        <div className="text-right">
          <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">Şu oy, {periodLabel(thisMonth.period)}</div>
          <div className={`text-2xl font-bold ${monthKpi < 0 ? 'text-red-600' : monthKpi === 0 ? 'text-gray-300' : 'text-green-700'}`}>{sum(monthKpi)}</div>
        </div>
      </div>

      {rules.length > 0 && (
        <div className="mt-5 border-t border-gray-100 pt-4">
          <div className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Qaysi iş uçun qança KPI</div>
          <div className="space-y-4">
            {groupRules(shownRules).map(([group, items]) => (
              <div key={group}>
                <div className="mb-1.5 text-sm font-semibold text-gray-800">{group}</div>
                <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {items.map(({ rule, name }) => {
                    const amount = amountOf(rule);
                    return (
                      <li key={rule.key} className="rounded-lg border border-gray-200 bg-gray-50/60 px-3 py-2">
                        <div className="truncate text-sm text-gray-600" title={name}>{name}</div>
                        <div className="font-bold text-green-700">{amount.text}</div>
                        {amount.hint && <div className="text-xs text-gray-400">{amount.hint}</div>}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
          {rules.length > RULES_SHOWN && (
            <button type="button" onClick={() => setAllRules((value) => !value)} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-gray-600 hover:text-gray-900">
              {allRules ? 'Kamroq körsatiş' : `Yana ${rules.length - RULES_SHOWN} ta iş`}
              <ChevronDown size={14} className={allRules ? 'rotate-180' : ''} />
            </button>
          )}
        </div>
      )}

      {months.length > 0 && (
        <div className="mt-5 border-t border-gray-100 pt-4">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Oylar böyiça</div>
          <ul className="divide-y divide-gray-100 rounded-xl border border-gray-100">
            {shownMonths.map((item) => (
              <li key={item.period} className="px-4 py-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <b className="capitalize">{periodLabel(item.period)}</b>
                  <span className={`font-bold ${item.kpiAmount < 0 ? 'text-red-600' : 'text-green-700'}`}>{sum(item.kpiAmount)}</span>
                </div>
                {partsOf(item).length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {partsOf(item).map(([label, value]) => (
                      <span key={label} className="rounded-md bg-gray-100 px-2 py-0.5 text-xs text-gray-600">{label}: {sum(value)}</span>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
          {months.length > MONTHS_SHOWN && (
            <button type="button" onClick={() => setAllMonths((value) => !value)} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-gray-600 hover:text-gray-900">
              {allMonths ? 'Kamroq körsatiş' : `Oldingi oylar (${months.length - MONTHS_SHOWN} ta)`}
              <ChevronDown size={14} className={allMonths ? 'rotate-180' : ''} />
            </button>
          )}
        </div>
      )}
      {months.length === 0 && <p className="mt-4 text-sm text-gray-500">Hali KPI yozilmagan. Birinçi işingiz bajarilgaç şu yerda körinadi.</p>}
    </section>
  );
}
