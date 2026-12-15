import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowDownRight, ArrowUpRight, BookOpen, CalendarCheck, ClipboardList, Gavel, ListChecks, Minus, TrendingUp, Users, Wallet } from "lucide-react";
import { getApplicationStats, getStudentStats, type StudentStats } from "../services/api";
import { getCeoOverview, type CeoOverview } from "../services/academicApi";
import { getTaskStats, type TaskStats } from "../services/tasksApi";
import { getAdminUser } from "../services/auth";
import { panelPath, moduleUrl } from "../services/subdomains";
import { useLegal } from "../legal/useLegal";
import { money } from "./ui";
import "./ceo-dashboard.css";

const MONTHS = ["yan", "fev", "mar", "apr", "may", "iyun", "iyul", "avg", "sen", "okt", "noy", "dek"];
const monthName = (key: string) => MONTHS[Number(key.slice(5, 7)) - 1] ?? key;
const compact = (value: number) => {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)} mlrd`;
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")} mln`;
  if (abs >= 1_000) return `${Math.round(value / 1_000)} ming`;
  return String(Math.round(value));
};
const greeting = () => {
  const hour = new Date().getHours();
  return hour < 5 ? "Xayrli tun" : hour < 12 ? "Xayrli tong" : hour < 18 ? "Xayrli kun" : "Xayrli kech";
};

function Delta({ now, prev, unit = "%", invert = false, suffix = "oldingisiga nisbatan" }: { now: number | null; prev: number | null; unit?: "%" | "pp"; invert?: boolean; suffix?: string }) {
  if (now === null || prev === null || (unit === "%" && prev === 0)) return <span className="cd-delta is-flat"><Minus size={13} />Taqqoslash yo‘q</span>;
  const diff = unit === "%" ? ((now - prev) / prev) * 100 : now - prev;
  const rounded = Math.round(diff * 10) / 10;
  if (rounded === 0) return <span className="cd-delta is-flat"><Minus size={13} />O‘zgarmagan</span>;
  const good = invert ? rounded < 0 : rounded > 0;
  const Icon = rounded > 0 ? ArrowUpRight : ArrowDownRight;
  return <span className={`cd-delta ${good ? "is-good" : "is-bad"}`}><Icon size={14} />{rounded > 0 ? "+" : ""}{rounded}{unit === "%" ? "%" : " pp"} <small>{suffix}</small></span>;
}

function Kpi({ icon, label, value, note, to, tone = "navy" }: { icon: ReactNode; label: string; value: ReactNode; note: ReactNode; to: string; tone?: "navy" | "green" | "amber" | "red" }) {
  return (
    <Link to={panelPath(to)} className={`cd-kpi is-${tone}`}>
      <span className="cd-kpi-icon">{icon}</span>
      <span className="cd-kpi-label">{label}</span>
      <strong className="cd-kpi-value">{value}</strong>
      <span className="cd-kpi-note">{note}</span>
    </Link>
  );
}

function RevenueChart({ series }: { series: CeoOverview["series"] }) {
  const max = Math.max(1, ...series.flatMap((row) => [row.income, row.expenses + row.payroll + row.kpi]));
  return (
    <div className="cd-chart" role="img" aria-label="Oxirgi 6 oy tushum va xarajat">
      {series.map((row, index) => {
        const spend = row.expenses + row.payroll + row.kpi;
        const last = index === series.length - 1;
        return (
          <div key={row.month} className={`cd-chart-col${last ? " is-current" : ""}`} title={`${monthName(row.month)}: tushum ${money(row.income)}, xarajat ${money(spend)}`}>
            <div className="cd-chart-bars">
              <i className="is-income" style={{ height: `${Math.max(3, (row.income / max) * 100)}%` }} />
              <i className="is-spend" style={{ height: `${Math.max(3, (spend / max) * 100)}%` }} />
            </div>
            <span>{monthName(row.month)}<small>{compact(row.income)}</small></span>
          </div>
        );
      })}
    </div>
  );
}

const FUNNEL: { status: string; label: string }[] = [
  { status: "waiting", label: "Imtihon kutmoqda" },
  { status: "testing", label: "Imtihonda" },
  { status: "tested", label: "Test topshirgan" },
  { status: "grouped", label: "Guruhga biriktirilgan" },
];

export default function AdminDashboard() {
  const user = getAdminUser();
  const legal = useLegal();
  const [ceo, setCeo] = useState<CeoOverview | null>(null);
  const [apps, setApps] = useState<{ new: number; total: number } | null>(null);
  const [students, setStudents] = useState<StudentStats | null>(null);
  const [tasks, setTasks] = useState<TaskStats | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getCeoOverview().then(setCeo).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Ma’lumotni yuklab bo‘lmadi."));
    getApplicationStats().then(setApps).catch(() => undefined);
    getStudentStats().then(setStudents).catch(() => undefined);
    getTaskStats().then(setTasks).catch(() => undefined);
  }, []);

  const current = ceo?.series[ceo.series.length - 1];
  const occupancy = ceo && ceo.groups.seats > 0 ? Math.round((ceo.groups.filled / ceo.groups.seats) * 100) : null;
  const openCases = useMemo(() => legal.cases.filter((item) => item.status === "new" || item.status === "in_progress"), [legal.cases]);
  const casesAmount = openCases.reduce((sum, item) => sum + item.amount, 0);
  const funnelMax = Math.max(1, ...(ceo?.students.funnel.map((row) => row.count) ?? [1]));
  const funnelCount = (status: string) => ceo?.students.funnel.find((row) => row.status === status)?.count ?? 0;

  const attention = [
    tasks && tasks.totals.overdue > 0 && { icon: <ListChecks size={18} />, text: `${tasks.totals.overdue} ta vazifa muddatidan o‘tgan`, to: "/admin/tasks", tone: "red" },
    ceo && ceo.debt.debtors > 0 && { icon: <Wallet size={18} />, text: `${ceo.debt.debtors} ta qarzdor · ${money(ceo.debt.total)}`, to: "/admin/finance", tone: "amber" },
    apps && apps.new > 0 && { icon: <ClipboardList size={18} />, text: `${apps.new} ta yangi ariza javob kutmoqda`, to: "/admin/applications", tone: "amber" },
    students && students.waiting + students.testing > 0 && { icon: <Users size={18} />, text: `${students.waiting + students.testing} ta o‘quvchi imtihon kutmoqda`, to: "/admin/exam", tone: "navy" },
    openCases.length > 0 && { icon: <Gavel size={18} />, text: `${openCases.length} ta ochiq yuridik shikoyat · ${money(casesAmount)}`, to: "", href: moduleUrl("yurist", "/cases"), tone: "red" },
    occupancy !== null && occupancy < 60 && { icon: <BookOpen size={18} />, text: `Guruhlar atigi ${occupancy}% to‘lgan`, to: "/admin/groups", tone: "amber" },
  ].filter(Boolean) as { icon: ReactNode; text: string; to: string; href?: string; tone: string }[];

  return (
    <div className="cd-page">
      <header className="cd-head">
        <div>
          <span className="cd-eyebrow">RAHBAR PANELI</span>
          <h2>{greeting()}{user?.fullName ? `, ${user.fullName.split(" ")[0]}` : ""}</h2>
          <p>Markazning bugungi holati: pul, o‘quvchilar va e’tibor talab qiladigan ishlar.</p>
        </div>
      </header>

      {error && <p role="alert" className="cd-error">{error}</p>}

      <section className="cd-kpis" aria-label="Asosiy ko‘rsatkichlar">
        <Kpi tone="green" to="/admin/finance" icon={<TrendingUp size={20} />} label="Shu oy tushum" value={current ? `${compact(current.income)} so‘m` : "—"} note={<Delta now={current?.income ?? null} prev={ceo?.prevSameDay.income ?? null} suffix="o‘tgan oyning shu kuniga nisbatan" />} />
        <Kpi tone={ceo && ceo.debt.total > 0 ? "red" : "navy"} to="/admin/finance" icon={<Wallet size={20} />} label="Umumiy qarzdorlik" value={ceo ? `${compact(ceo.debt.total)} so‘m` : "—"} note={ceo ? `${ceo.debt.debtors} ta o‘quvchi qarzdor` : ""} />
        <Kpi to="/admin/students" icon={<Users size={20} />} label="Faol o‘quvchilar" value={ceo ? ceo.students.active : "—"} note={current ? <>Shu oy yangi: <b>{current.students}</b> <Delta now={current.students} prev={ceo?.prevSameDay.students ?? null} suffix="o‘tgan oyga nisbatan" /></> : ""} />
        <Kpi tone="green" to="/admin/attendance" icon={<CalendarCheck size={20} />} label="Davomat · 30 kun" value={ceo?.attendance.rate != null ? `${ceo.attendance.rate}%` : "—"} note={<Delta unit="pp" now={ceo?.attendance.rate ?? null} prev={ceo?.attendance.prevRate ?? null} suffix="oldingi 30 kunga nisbatan" />} />
        <Kpi tone={occupancy !== null && occupancy < 60 ? "amber" : "navy"} to="/admin/groups" icon={<BookOpen size={20} />} label="Guruhlar to‘ldirilishi" value={occupancy !== null ? `${occupancy}%` : "—"} note={ceo ? `${ceo.groups.filled} / ${ceo.groups.seats} o‘rin · ${ceo.groups.groups} guruh` : ""} />
      </section>

      <div className="cd-grid">
        <section className="cd-card cd-span-2">
          <div className="cd-card-head">
            <div><h3>Tushum va xarajat</h3><p>Oxirgi 6 oy · xarajat = xarajatlar + xodim oyligi + KPI</p></div>
            <div className="cd-legend"><span><i className="is-income" />Tushum</span><span><i className="is-spend" />Xarajat</span></div>
          </div>
          {ceo ? <RevenueChart series={ceo.series} /> : <div className="cd-skeleton" />}
          {current && current.income > 0 && (
            <div className="cd-split" aria-label="Shu oy tushum tarkibi">
              <div className="cd-split-bar">
                <span style={{ width: `${(current.course / current.income) * 100}%` }} />
                <span className="is-book" style={{ width: `${(current.book / current.income) * 100}%` }} />
              </div>
              <div className="cd-split-legend">
                <span><i />Kurs <b>{Math.round((current.course / current.income) * 1000) / 10}%</b> · {compact(current.course)} so‘m</span>
                <span><i className="is-book" />Kitob <b>{Math.round((current.book / current.income) * 1000) / 10}%</b> · {compact(current.book)} so‘m</span>
                <Link to={panelPath("/admin/analytics")} className="cd-link">Batafsil analitika</Link>
              </div>
            </div>
          )}
          {current && (
            <dl className="cd-facts">
              <div><dt>Shu oy xarajat (oyliksiz)</dt><dd>{money(current.expenses)}</dd></div>
              <div><dt>Shu oy xodimlarga</dt><dd>{money(current.payroll + current.kpi)}</dd><small>oylik {money(current.payroll)} + KPI {money(current.kpi)}</small></div>
              <div><dt>Shu oy qoldiq</dt><dd className={current.balance < 0 ? "is-bad" : "is-good"}>{money(current.balance)}</dd></div>
              <div><dt>6 oy tushum</dt><dd>{money(ceo!.series.reduce((sum, row) => sum + row.income, 0))}</dd></div>
            </dl>
          )}
        </section>

        <section className="cd-card">
          <div className="cd-card-head"><div><h3>E’tibor talab qiladi</h3><p>Hozir hal qilinadigan ishlar</p></div></div>
          {attention.length === 0 ? (
            <p className="cd-empty">Hammasi joyida: shoshilinch ish yo‘q.</p>
          ) : (
            <ul className="cd-attention">
              {attention.map((item) => {
                const content = <><span className={`cd-attn-icon is-${item.tone}`}>{item.icon}</span><span>{item.text}</span><ArrowUpRight size={16} /></>;
                return <li key={item.text}>{item.href ? <a href={item.href}>{content}</a> : <Link to={panelPath(item.to)}>{content}</Link>}</li>;
              })}
            </ul>
          )}
        </section>

        <section className="cd-card">
          <div className="cd-card-head"><div><h3>O‘quvchilar oqimi</h3><p>Ro‘yxat → imtihon → guruh</p></div><Link to={panelPath("/admin/students")} className="cd-link">Qabul</Link></div>
          <ul className="cd-funnel">
            {FUNNEL.map(({ status, label }) => (
              <li key={status}>
                <div><span>{label}</span><b>{funnelCount(status)}</b></div>
                <i><em style={{ width: `${(funnelCount(status) / funnelMax) * 100}%` }} /></i>
              </li>
            ))}
          </ul>
        </section>

        <section className="cd-card">
          <div className="cd-card-head"><div><h3>Vazifalar</h3><p>Xodimlarga berilgan</p></div><Link to={panelPath("/admin/tasks")} className="cd-link">Hammasi</Link></div>
          <div className="cd-mini">
            <div><b>{tasks?.totals.total ?? "—"}</b><span>Jami</span></div>
            <div><b>{tasks ? tasks.totals.inProgress + tasks.totals.pending : "—"}</b><span>Jarayonda</span></div>
            <div><b>{tasks ? `${tasks.totals.completionRate}%` : "—"}</b><span>Bajarilgan</span></div>
            <div className={tasks && tasks.totals.overdue > 0 ? "is-bad" : ""}><b>{tasks?.totals.overdue ?? "—"}</b><span>Muddati o‘tgan</span></div>
          </div>
        </section>

        <section className="cd-card">
          <div className="cd-card-head"><div><h3>Yuridik bo‘lim</h3><p>Qarz undirish</p></div><a href={moduleUrl("yurist", "/")} className="cd-link">Ochish</a></div>
          <div className="cd-mini">
            <div><b>{openCases.length}</b><span>Ochiq ish</span></div>
            <div><b>{compact(casesAmount)}</b><span>Qarz summasi</span></div>
            <div><b>{compact(legal.cases.reduce((sum, item) => sum + item.recoveredAmount, 0))}</b><span>Undirilgan</span></div>
            <div><b>{legal.cases.filter((item) => item.status === "resolved").length}</b><span>Hal bo‘lgan</span></div>
          </div>
        </section>
      </div>
    </div>
  );
}
