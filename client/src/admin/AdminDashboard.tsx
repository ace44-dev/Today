import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, BookOpen, ClipboardList, FileCheck2, Gavel, Hourglass, ListChecks, Target, TrendingUp, Users, Wallet } from "lucide-react";
import { getApplicationStats, getStudentStats, type StudentStats } from "../services/api";
import { getCeoOverview, type CeoOverview } from "../services/academicApi";
import { getTaskStats, type TaskStats } from "../services/tasksApi";
import { getAdminUser } from "../services/auth";
import { panelPath, moduleUrl } from "../services/subdomains";
import { useLegal } from "../legal/useLegal";
import { money } from "./ui";
import { AreaChart, Columns } from "./analytics-charts";
import "./analytics.css";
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
const som = (value: number) => `${compact(value)} söm`;
const greeting = () => {
  const hour = new Date().getHours();
  return hour < 5 ? "Xayrli tun" : hour < 12 ? "Xayrli tong" : hour < 18 ? "Xayrli kun" : "Xayrli keç";
};
const C = { navy: "#0f1b33", green: "#1f9d6a", gray: "#b9c3d6", amber: "#d9a441", red: "#c8553d", blue: "#4a78c2" };

function Kpi({ icon, label, value, hint, to, tone = "navy", children }: { icon: ReactNode; label: string; value: ReactNode; hint?: string; to: string; tone?: "navy" | "green" | "amber" | "red"; children?: ReactNode }) {
  return (
    <Link to={panelPath(to)} className={`cd-kpi is-${tone}`} title={hint}>
      <span className="cd-kpi-icon">{icon}</span>
      <span className="cd-kpi-label">{label}</span>
      <strong className="cd-kpi-value">{value}</strong>
      {children}
    </Link>
  );
}

function ChartCard({ title, note, link, children }: { title: string; note?: string; link?: { to: string; label: string }; children: ReactNode }) {
  return (
    <section className="cd-card">
      <div className="cd-card-head">
        <div><h3>{title}</h3>{note && <p>{note}</p>}</div>
        {link && <Link to={panelPath(link.to)} className="cd-link">{link.label}</Link>}
      </div>
      {children}
    </section>
  );
}

function RevenueChart({ series, plan }: { series: CeoOverview["series"]; plan: number }) {
  const max = Math.max(1, plan, ...series.flatMap((row) => [row.income, row.expenses + row.payroll + row.kpi]));
  return (
    <div className="cd-chart" role="img" aria-label="Oxirgi 6 oy tuşum va xarajat">
      {series.map((row, index) => {
        const spend = row.expenses + row.payroll + row.kpi;
        const last = index === series.length - 1;
        return (
          <div key={row.month} className={`cd-chart-col${last ? " is-current" : ""}`} title={`${monthName(row.month)}: tushum ${money(row.income)}, xarajat ${money(spend)}${last && plan > 0 ? `, reja ${money(plan)}` : ""}`}>
            <div className="cd-chart-bars">
              <i className="is-income" style={{ height: `${Math.max(3, (row.income / max) * 100)}%` }} />
              <i className="is-spend" style={{ height: `${Math.max(3, (spend / max) * 100)}%` }} />
              {last && plan > 0 && <s className="cd-plan-line" style={{ bottom: `${(plan / max) * 100}%` }} />}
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
  { status: "tested", label: "Test topşirgan" },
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
    getCeoOverview().then(setCeo).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Ma’lumotni yuklab bölmadi."));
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

  // Reja = shu oy o'quvchilardan kutilgan pul (markaz boshqa yo'l bilan daromad olmaydi). Oy qancha o'tgan bo'lsa, shuncha bajarilgan bo'lishi kerak.
  const plan = ceo?.plan ?? null;
  const planPct = plan && plan.expected > 0 ? Math.round((plan.collected / plan.expected) * 100) : null;
  const missing = plan ? Math.max(0, plan.expected - plan.collected) : 0;
  const now = new Date();
  const monthPct = Math.round((now.getDate() / new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()) * 100);
  const planTone = planPct === null ? "navy" : planPct >= monthPct ? "green" : planPct >= monthPct - 15 ? "amber" : "red";

  const charts = useMemo(() => {
    if (!ceo) return null;
    let run = 0;
    return {
      dayLabels: ceo.charts.daily.map((row) => String(Number(row.date.slice(8, 10)))),
      cumulative: ceo.charts.daily.map((row) => (run += row.amount)),
      planLine: ceo.charts.daily.map(() => ceo.plan.expected),
    };
  }, [ceo]);

  const attention = [
    ceo?.exams && ceo.exams.ungraded > 0 && { icon: <FileCheck2 size={18} />, text: `${ceo.exams.ungraded} ta imtihon baholanmagan${ceo.exams.aiFailed > 0 ? ` (${ceo.exams.aiFailed} tasida AI baholay olmadi)` : ""}`, to: "/admin/exam/results", tone: "amber" },
    tasks && tasks.totals.overdue > 0 && { icon: <ListChecks size={18} />, text: `${tasks.totals.overdue} ta vazifa muddatidan ötgan`, to: "/admin/tasks", tone: "red" },
    ceo && ceo.debt.debtors > 0 && { icon: <Wallet size={18} />, text: `${ceo.debt.debtors} ta qarzdor · ${money(ceo.debt.total)}`, to: "/admin/finance", tone: "amber" },
    apps && apps.new > 0 && { icon: <ClipboardList size={18} />, text: `${apps.new} ta yangi ariza javob kutmoqda`, to: "/admin/applications", tone: "amber" },
    students && students.waiting + students.testing > 0 && { icon: <Users size={18} />, text: `${students.waiting + students.testing} ta öquvçi imtihon kutmoqda`, to: "/admin/exam", tone: "navy" },
    openCases.length > 0 && { icon: <Gavel size={18} />, text: `${openCases.length} ta oçiq yuridik şikoyat · ${money(casesAmount)}`, to: "", href: moduleUrl("yurist", "/cases"), tone: "red" },
    occupancy !== null && occupancy < 60 && { icon: <BookOpen size={18} />, text: `Guruhlar atigi ${occupancy}% tölgan`, to: "/admin/groups", tone: "amber" },
  ].filter(Boolean) as { icon: ReactNode; text: string; to: string; href?: string; tone: string }[];

  return (
    <div className="cd-page">
      <header className="cd-head">
        <div>
          <span className="cd-eyebrow">RAHBAR PANELI</span>
          <h2>{greeting()}{user?.fullName ? `, ${user.fullName.split(" ")[0]}` : ""}</h2>
          <p>Markazning bugungi holati: pul, öquvçilar va e’tibor talab qiladigan işlar.</p>
        </div>
      </header>

      {error && <p role="alert" className="cd-error">{error}</p>}

      <section className="cd-kpis" aria-label="Şu oy rejasi va asosiy körsatkiçlar">
        <Kpi to="/admin/finance" icon={<Wallet size={20} />} label="Şu oy tuşişi kerak pul" value={plan ? som(plan.expected) : "—"} hint="Faol guruhlardagi öquvçilarning şu oylik tölovi" />
        <Kpi tone="green" to="/admin/finance" icon={<TrendingUp size={20} />} label="Şundan tuşgani" value={plan ? som(plan.collected) : "—"} hint="Şu oy tuşgan kurs tölovlari" />
        <Kpi tone={missing > 0 ? "red" : "green"} to="/admin/finance" icon={<Hourglass size={20} />} label="Hali tuşmagani" value={plan ? som(missing) : "—"} hint="Kutilgan pulning tölanmagan qismi" />
        <Kpi tone={planTone} to="/admin/finance" icon={<Target size={20} />} label="Reja bajarilişi" value={planPct === null ? "—" : planPct > 100 ? "100%+" : `${planPct}%`} hint={`Oy ${monthPct}% öttdi`}>
          {plan && plan.expected > 0 && <span className="cd-plan-bar" aria-hidden="true"><em style={{ width: `${Math.min(100, planPct ?? 0)}%` }} /><u style={{ left: `${monthPct}%` }} /></span>}
        </Kpi>
        <Kpi to="/admin/students" icon={<Users size={20} />} label="Faol öquvçilar" value={ceo ? ceo.students.active : "—"} hint={current ? `Şu oy yangi röyxatdan ötgan: ${current.students}` : undefined} />
      </section>

      <div className="cd-grid">
        <section className="cd-card cd-span-2 cd-chart-card">
          <div className="cd-card-head">
            <div><h3>Tuşum va xarajat</h3><p>Oxirgi 6 oy · xarajat = xarajatlar + xodim oyligi + KPI</p></div>
            <div className="cd-legend"><span><i className="is-income" />Tuşum</span><span><i className="is-spend" />Xarajat</span><span><i className="is-plan" />Şu oy rejasi</span></div>
          </div>
          {ceo ? <RevenueChart series={ceo.series} plan={ceo.plan.expected} /> : <div className="cd-skeleton" />}
        </section>

        <div className="cd-stack">
          <section className="cd-card">
            <div className="cd-card-head"><div><h3>E’tibor talab qiladi</h3><p>Hozir hal qilinadigan işlar</p></div></div>
            {attention.length === 0 ? (
              <p className="cd-empty">Hammasi joyida: şoşilinç iş yöq.</p>
            ) : (
              <ul className="cd-attention">
                {attention.map((item) => {
                  const content = <><span className={`cd-attn-icon is-${item.tone}`}>{item.icon}</span><span>{item.text}</span><ArrowUpRight size={16} /></>;
                  return <li key={item.text}>{item.href ? <a href={item.href}>{content}</a> : <Link to={panelPath(item.to)}>{content}</Link>}</li>;
                })}
              </ul>
            )}
          </section>
          <ChartCard title="Öquvçilar oqimi" note="Röyxat → imtihon → guruh" link={{ to: "/admin/students", label: "Qabul" }}>
            <ul className="cd-funnel">
              {FUNNEL.map(({ status, label }) => (
                <li key={status}>
                  <div><span>{label}</span><b>{funnelCount(status)}</b></div>
                  <i><em style={{ width: `${(funnelCount(status) / funnelMax) * 100}%` }} /></i>
                </li>
              ))}
            </ul>
          </ChartCard>
        </div>

        <section className="cd-card cd-span-2">
          <div className="cd-card-head"><div><h3>Şu oy tuşumi va reja</h3><p>Kunma-kun yig‘ilgan pul. Qora çiziq — oylik reja</p></div><Link to={panelPath("/admin/finance")} className="cd-link">Moliya</Link></div>
          {!ceo || !charts ? <div className="cd-skeleton" /> : (
            <AreaChart height={220} labels={charts.dayLabels} format={compact} series={[
              { name: "Yig‘ilgan", color: C.green, values: charts.cumulative, area: true },
              ...(ceo.plan.expected > 0 ? [{ name: "Reja", color: C.navy, values: charts.planLine }] : []),
            ]} />
          )}
        </section>

        <ChartCard title="Yangi öquvçilar" note="Oxirgi 12 oyda röyxatdan ötganlar" link={{ to: "/admin/students", label: "Öquvçilar" }}>
          {!ceo ? <div className="cd-skeleton" /> : (
            <Columns height={220} every={2} format={(v) => String(Math.round(v))} items={ceo.charts.intakeHistory.map((row) => ({ label: monthName(row.month), tip: `${monthName(row.month)}: ${row.count} ta`, parts: [{ key: "n", name: "Yangi öquvçi", value: row.count, color: C.green }] }))} />
          )}
        </ChartCard>
      </div>
    </div>
  );
}
