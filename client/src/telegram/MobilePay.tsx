import { useEffect, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { adminApi } from '../services/adminApi';
import { getMyKpiRules } from '../services/kpiApi';
import type { MyEarnings } from '../teacher/MyEarningsCard';
import { Loading, Notice } from './mobile/ui';
import './mobile-extras.css';

type Rule = Awaited<ReturnType<typeof getMyKpiRules>>[number];
const MONTHS = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];
const som = (value: number) => `${new Intl.NumberFormat('uz-UZ').format(Math.round(value))} söm`;
const nowPeriod = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const shift = (period: string, delta: number) => {
  const [y, m] = period.split('-').map(Number); const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const label = (period: string) => { const [y, m] = period.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; };
const day = (iso: string) => { const d = new Date(iso); return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3).toLowerCase()}`; };
const ruleAmount = (rule: Rule) => {
  if (rule.kind === 'plan') return rule.currency === 'USD' ? `${rule.amount} $` : som(rule.amount);
  if (!rule.levels.length) return som(rule.amount);
  const values = rule.levels.map((l) => l.amount); const lo = Math.min(...values), hi = Math.max(...values);
  return lo === hi ? som(lo) : `${new Intl.NumberFormat('uz-UZ').format(lo)}–${som(hi)}`;
};

/** O'qituvchi Mini App: oylik va KPI bitta oddiy ekranda. Raqamlar avval, tafsilot bosilganda. */
export default function MobilePay() {
  const [period, setPeriod] = useState(nowPeriod());
  const [data, setData] = useState<MyEarnings | null>(null);
  const [error, setError] = useState('');
  const [rules, setRules] = useState<Rule[]>([]);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [showRules, setShowRules] = useState(false);

  useEffect(() => {
    setData(null); setError('');
    adminApi<MyEarnings>(`/finance/teacher-earnings/me?period=${period}`).then(setData).catch((e: Error) => setError(e.message));
  }, [period]);
  useEffect(() => { getMyKpiRules().then(setRules).catch(() => setRules([])); }, []);

  const isNow = period === nowPeriod();

  return <div className="mx-page">
    <header className="mx-head"><h1>Oyligim</h1></header>

    <div className="mx-month" role="group" aria-label="Oy">
      <button type="button" onClick={() => setPeriod(shift(period, -1))} aria-label="Oldingi oy"><ChevronLeft size={22} /></button>
      <b>{label(period)}</b>
      <button type="button" onClick={() => setPeriod(shift(period, 1))} disabled={isNow} aria-label="Keyingi oy"><ChevronRight size={22} /></button>
    </div>

    {error && <Notice tone="error">{error}</Notice>}
    {!data && !error && <Loading />}
    {data && <>
      <div className="mx-hero">
        <span>{isNow ? 'Hozirgaça' : 'Jami'}</span>
        <b>{som(data.total)}</b>
        {data.paid ? <small className="tone-ok">Tölandi: {som(data.paid.amount)} · {day(data.paid.paidAt)}</small> : <small>{data.attended} ta dars hisoblandi</small>}
      </div>
      <ul className="mx-plain">
        <li><span><b>{data.role === 'support' ? 'Qoldirilgan darslar' : 'Darslar'}</b></span><em>{som(data.lessonsTotal)}</em></li>
        <li><span><b>KPI</b></span><em>{som(data.kpiTotal)}</em></li>
      </ul>

      {data.groups.length > 0 && <section className="mx-section"><h2>Guruhlar</h2><ul className="mx-topics">
        {data.groups.map((group) => {
          const key = String(group.groupId ?? group.name); const isOpen = openGroup === key;
          return <li key={key}>
            <button type="button" className="mx-topic-hit" aria-expanded={isOpen} onClick={() => setOpenGroup(isOpen ? null : key)}>
              <b>{group.name}</b><span className="mx-amount">{som(group.earned)}</span><ChevronDown size={18} className={isOpen ? 'is-up' : ''} />
            </button>
            {isOpen && <ul className="mx-sub">{group.students.map((st) => <li key={st.studentId}>
              <span><b>{st.studentName}</b><small>{st.attended} dars{st.missed ? ` · ${st.missed} kelmadi` : ''}</small></span><em>{som(st.earned)}</em>
            </li>)}</ul>}
          </li>;
        })}
      </ul></section>}

      <section className="mx-section"><h2>KPI</h2>
        {data.kpi.length === 0 ? <p className="mx-quiet">Bu oyda KPI yöq.</p> : <ul className="mx-plain">
          {data.kpi.map((item) => <li key={item.id}><span><b>{item.label ?? item.kind}</b><small>{day(item.createdAt)}</small></span>
            <em className={item.amount < 0 ? 'tone-late' : 'tone-ok'}>{item.amount < 0 ? '−' : '+'}{som(Math.abs(item.amount))}</em></li>)}
        </ul>}
      </section>

      {rules.length > 0 && <section className="mx-section">
        <button type="button" className="mx-toggle" aria-expanded={showRules} onClick={() => setShowRules(!showRules)}>KPI nimalar uçun beriladi<ChevronDown size={18} className={showRules ? 'is-up' : ''} /></button>
        {showRules && <ul className="mx-plain">{rules.map((rule) => <li key={rule.key}><span><b>{rule.label}</b></span><em>{ruleAmount(rule)}</em></li>)}</ul>}
      </section>}
    </>}
  </div>;
}
