import { useMemo, useState } from 'react';
import { AlertTriangle, TrendingUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getAdminUser } from '../services/auth';
import { currentMonthKey, kpiLedger, monthKey } from './resultsStore';
import { useResults } from './useResults';
import { eventKpiEntries } from './eventsStore';
import { useEvents } from './useEvents';
import { teacherRoute } from '../teacher/teacherRoutes';
import '../teacher/teacher-results.css';

const monthLabel = (key: string) => {
  const [year, month] = key.split('-').map(Number);
  return new Intl.DateTimeFormat('uz-UZ', { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1));
};

const Unit = () => <i className="kpi-unit" style={{ marginLeft: 6, fontSize: '.4em', fontStyle: 'normal', fontWeight: 600, opacity: .7, letterSpacing: 0 }}>ming so‘m</i>;

export default function KpiPanel({ embedded = false }: { embedded?: boolean }) {
  const teacherId = getAdminUser()?.id ?? 0;
  const { results, warnings } = useResults();
  const { events } = useEvents();
  const [month, setMonth] = useState(currentMonthKey());

  const ledger = useMemo(
    () => [...kpiLedger(results, teacherId), ...eventKpiEntries(events, teacherId)].sort((a, b) => b.at.localeCompare(a.at)),
    [results, events, teacherId],
  );
  const monthEntries = useMemo(() => ledger.filter((entry) => monthKey(entry.at) === month), [ledger, month]);
  const monthTotal = monthEntries.reduce((sum, entry) => sum + entry.points, 0);
  const earned = monthEntries.filter((entry) => entry.kind === 'earn').reduce((sum, entry) => sum + entry.points, 0);
  const revoked = monthEntries.filter((entry) => entry.kind === 'revoke').reduce((sum, entry) => sum + entry.points, 0);
  const allTime = ledger.reduce((sum, entry) => sum + entry.points, 0);
  const unread = warnings.filter((warning) => warning.teacherId === teacherId && !warning.read).length;

  const bySource = useMemo(() => {
    const map = new Map<string, { points: number; count: number }>();
    for (const entry of monthEntries) {
      const key = entry.source;
      const row = map.get(key) ?? { points: 0, count: 0 };
      row.points += entry.points;
      if (entry.kind === 'earn') row.count += 1;
      map.set(key, row);
    }
    return [...map.entries()].sort((a, b) => b[1].points - a[1].points);
  }, [monthEntries]);

  return <div className="results-page">
    <div className="kpi-head"><h2>KPI</h2><label className="results-month">Oy<input type="month" value={month} max={currentMonthKey()} onChange={(e) => e.target.value && setMonth(e.target.value)} /></label></div>

    {unread > 0 && <p className="results-alert" role="alert"><AlertTriangle size={16} /> Sizda {unread} ta yangi ogohlantirish bor.{!embedded && <> <Link to={teacherRoute('/teacher/results')}>Ko‘rish</Link></>}</p>}

    <section className="kpi-cards">
      <article className="kpi-card main"><small>{monthLabel(month)}</small><strong>{monthTotal}<Unit /></strong><span><TrendingUp size={15} /> shu oydagi KPI</span></article>
      <article className="kpi-card"><small>Olingan</small><strong>+{earned}<Unit /></strong></article>
      <article className="kpi-card"><small>Bekor qilingan</small><strong>{revoked}<Unit /></strong></article>
      <article className="kpi-card"><small>Jami (barcha vaqt)</small><strong>{allTime}<Unit /></strong></article>
    </section>

    {bySource.length > 0 && <section className="results-list">
      <h2>Qaysi natijalardan</h2>
      <ul>{bySource.map(([title, row]) => <li key={title}><div><strong>{title}</strong><small>{row.count} ta natija</small></div><div className="results-side"><b className={row.points < 0 ? 'is-revoked' : ''}>{row.points > 0 ? '+' : ''}{row.points} ming so‘m</b></div></li>)}</ul>
    </section>}

    <section className="results-list">
      <h2>KPI tarixi — {monthLabel(month)}</h2>
      {monthEntries.length === 0 ? <p className="results-empty">Bu oyda KPI yozuvlari yo‘q. {!embedded && <Link to={teacherRoute('/teacher/results')}>Natija yuklash</Link>}</p> : <ul>
        {monthEntries.map((entry) => <li key={entry.id} className={entry.kind === 'revoke' ? 'is-flagged' : ''}>
          <div><strong>{entry.title}</strong><span>{entry.detail}</span><small>{new Date(entry.at).toLocaleString('uz-UZ')}</small></div>
          <div className="results-side"><b className={entry.points < 0 ? 'is-revoked' : ''}>{entry.points > 0 ? '+' : ''}{entry.points} ming so‘m</b></div>
        </li>)}
      </ul>}
    </section>
  </div>;
}
