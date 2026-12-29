import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle, ArrowUpRight, Banknote, BookOpen, CalendarCheck, ChevronDown, ClipboardList, FileCheck2, Gauge, Gavel, GraduationCap,
  HeartHandshake, ListChecks, PhoneCall, Receipt, RefreshCw, Target, TrendingUp, Users, UsersRound, Wallet,
} from "lucide-react";
import { getApplicationStats, getStudentStats, type StudentStats } from "../services/api";
import { getAnalytics, getBookEconomics, getCeoOverview, getDailyControl, type Analytics, type BookEconomics, type CeoOverview, type DailyControl } from "../services/academicApi";
import { getTaskStats, type TaskStats } from "../services/tasksApi";
import { getAdminUser } from "../services/auth";
import { panelPath, moduleUrl } from "../services/subdomains";
import { useLegal } from "../legal/useLegal";
import DayInput from "../components/DayInput";
import { money } from "./ui";
import { Columns, Funnel } from "./analytics-charts";
import { BooksSection, ExpensesSection } from "./AnalyticsBooksExpenses";
import { compact, pctText, share } from "./analytics-utils";
import "./analytics.css";
import "./ceo-dashboard.css";

/**
 * Yoshulli bosh sahifasi: avvalgi "Boshqaruv paneli", "Analitika" va "Moliya" bitta sahifada (rahbar qarori, 28.12).
 * Bitta davr tanlanadi va hamma raqam shu davr bo'yicha. Tafsilot kerak bo'lsa, kartani bosib ichiga kiriladi.
 */

const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const shift = (days: number) => { const d = new Date(); d.setDate(d.getDate() - days); return iso(d); };
const monthStart = () => { const d = new Date(); return iso(new Date(d.getFullYear(), d.getMonth(), 1)); };
const PRESETS: { id: string; label: string; from: () => string }[] = [
  { id: "today", label: "Bugun", from: () => iso(new Date()) },
  { id: "7", label: "7 kun", from: () => shift(6) },
  { id: "month", label: "Şu oy", from: monthStart },
  { id: "30", label: "30 kun", from: () => shift(29) },
  { id: "90", label: "3 oy", from: () => shift(89) },
  { id: "365", label: "1 yil", from: () => shift(364) },
];
const MONTHS = ["yan", "fev", "mar", "apr", "may", "iyun", "iyul", "avg", "sen", "okt", "noy", "dek"];
const monthName = (key: string) => MONTHS[Number(key.slice(5, 7)) - 1] ?? key;
const fullDate = (value: string) => `${value.slice(8, 10)}.${value.slice(5, 7)}.${value.slice(0, 4)}`;
const som = (value: number) => `${value < 0 ? "−" : ""}${compact(Math.abs(value))} söm`;
const greeting = () => {
  const hour = new Date().getHours();
  return hour < 5 ? "Xayrli tun" : hour < 12 ? "Xayrli tong" : hour < 18 ? "Xayrli kun" : "Xayrli keç";
};
const C = { navy: "#0f1b33", blue: "#4a78c2", green: "#1f9d6a" };

type Tone = "navy" | "green" | "amber" | "red";
type Drill = "expenses" | "books" | null;

/** Pul kartasi. `to` bo'lsa ichiga kiradi, `onOpen` bo'lsa shu sahifada tafsilotni ochadi. */
function MoneyCard({ icon, label, value, sub, tone = "navy", to, onOpen, open }: {
  icon: ReactNode; label: string; value: string; sub?: ReactNode; tone?: Tone; to?: string; onOpen?: () => void; open?: boolean;
}) {
  const body = (
    <>
      <span className="cd-kpi-icon">{icon}</span>
      <span className="cd-kpi-label">{label}</span>
      <strong className="cd-kpi-value">{value}</strong>
      {sub && <span className="cd-kpi-sub">{sub}</span>}
      {(to || onOpen) && <span className="cd-kpi-go" aria-hidden="true">{onOpen ? <ChevronDown size={15} className={open ? "is-open" : ""} /> : <ArrowUpRight size={15} />}</span>}
    </>
  );
  if (to) return <Link to={panelPath(to)} className={`cd-kpi is-${tone}`}>{body}</Link>;
  if (onOpen) return <button type="button" className={`cd-kpi is-${tone}${open ? " is-open" : ""}`} aria-expanded={open} onClick={onOpen}>{body}</button>;
  return <div className={`cd-kpi is-${tone} is-static`}>{body}</div>;
}

function Card({ title, note, link, children, wide }: { title: string; note?: string; link?: { to: string; label: string; href?: string }; children: ReactNode; wide?: boolean }) {
  return (
    <section className={`cd-card${wide ? " cd-span-3" : ""}`}>
      <div className="cd-card-head">
        <div><h3>{title}</h3>{note && <p>{note}</p>}</div>
        {link && <Link to={panelPath(link.to)} className="cd-link">{link.label}</Link>}
      </div>
      {children}
    </section>
  );
}

export default function AdminDashboard() {
  const user = getAdminUser();
  const legal = useLegal();
  const [preset, setPreset] = useState("month");
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(iso(new Date()));
  const [data, setData] = useState<Analytics | null>(null);
  const [books, setBooks] = useState<BookEconomics | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [drill, setDrill] = useState<Drill>(null);
  const [ceo, setCeo] = useState<CeoOverview | null>(null);
  const [daily, setDaily] = useState<DailyControl | null>(null);
  const [apps, setApps] = useState<{ new: number; total: number } | null>(null);
  const [students, setStudents] = useState<StudentStats | null>(null);
  const [tasks, setTasks] = useState<TaskStats | null>(null);

  const load = useCallback(async (start: string, end: string) => {
    if (start > end) { setError("Boşlaniş sanasi tugaş sanasidan keyin bölişi mumkin emas."); return; }
    setLoading(true); setError("");
    try {
      const [analytics, bookData] = await Promise.all([getAnalytics(start, end), getBookEconomics(start, end).catch(() => null)]);
      setData(analytics); setBooks(bookData);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Ma’lumotni yuklab bölmadi."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(from, to); }, [from, to, load]);
  useEffect(() => {
    getCeoOverview().then(setCeo).catch(() => undefined);
    getDailyControl().then(setDaily).catch(() => undefined);
    getApplicationStats().then(setApps).catch(() => undefined);
    getStudentStats().then(setStudents).catch(() => undefined);
    getTaskStats().then(setTasks).catch(() => undefined);
  }, []);

  function choose(id: string) {
    const item = PRESETS.find((p) => p.id === id);
    if (!item) return;
    setPreset(id); setFrom(item.from()); setTo(iso(new Date()));
  }

  const view = useMemo(() => {
    if (!data) return null;
    const m = data.money;
    const income = m.course + m.book;
    const spend = m.expenses + m.bookCost + m.teacherPay + m.supportPay + m.payroll + m.kpi;
    const coll = data.extra.money.collection;
    const groupsSeats = data.groups.reduce((sum, g) => sum + g.capacity, 0);
    const groupsFilled = data.groups.reduce((sum, g) => sum + g.filled, 0);
    return {
      m, income, spend, profit: income - spend,
      planPct: coll.expected > 0 ? Math.round((coll.collected / coll.expected) * 100) : null, coll,
      active: data.students.byStatus.find((r) => r.label === "grouped")?.count ?? 0,
      fillPct: groupsSeats > 0 ? Math.round((groupsFilled / groupsSeats) * 100) : null,
      bookDebt: books ? Math.max(0, books.totals.revenue - books.totals.collected) : null,
    };
  }, [data, books]);

  const now = new Date();
  const monthPct = Math.round((now.getDate() / new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()) * 100);
  const planTone: Tone = !view || view.planPct === null ? "navy" : view.planPct >= monthPct ? "green" : view.planPct >= monthPct - 15 ? "amber" : "red";
  const toggle = (next: Exclude<Drill, null>) => setDrill((cur) => (cur === next ? null : next));

  const openCases = useMemo(() => legal.cases.filter((item) => item.status === "new" || item.status === "in_progress"), [legal.cases]);
  const retention = daily?.retention;
  const attention = [
    ceo?.exams && ceo.exams.ungraded > 0 && { icon: <FileCheck2 size={18} />, text: `${ceo.exams.ungraded} ta imtihon baholanmagan${ceo.exams.aiFailed > 0 ? ` (${ceo.exams.aiFailed} tasida AI baholay olmadi)` : ""}`, to: "/admin/exam/results", tone: "amber" },
    tasks && tasks.totals.overdue > 0 && { icon: <ListChecks size={18} />, text: `${tasks.totals.overdue} ta vazifa muddatidan ötgan`, to: "/admin/tasks", tone: "red" },
    apps && apps.new > 0 && { icon: <ClipboardList size={18} />, text: `${apps.new} ta yangi ariza javob kutmoqda`, to: "/admin/applications", tone: "amber" },
    students && students.waiting + students.testing > 0 && { icon: <Users size={18} />, text: `${students.waiting + students.testing} ta öquvçi imtihon kutmoqda`, to: "/admin/exam", tone: "navy" },
    openCases.length > 0 && { icon: <Gavel size={18} />, text: `${openCases.length} ta oçiq yuridik iş · ${money(openCases.reduce((s, c) => s + c.amount, 0))}`, to: "", href: moduleUrl("yurist", "/cases"), tone: "red" },
    view && view.fillPct !== null && view.fillPct < 60 && { icon: <UsersRound size={18} />, text: `Guruhlar atigi ${view.fillPct}% tölgan`, to: "/admin/groups", tone: "amber" },
    retention && retention.percent !== null && !retention.passed && { icon: <HeartHandshake size={18} />, text: `Saqlab qoliş ${retention.percent}% · maqsad ${retention.threshold}%`, to: "/admin/retention", tone: "red" },
  ].filter(Boolean) as { icon: ReactNode; text: string; to: string; href?: string; tone: string }[];

  const sales = daily?.sales;
  const cohort = data?.extra.students.cohort;
  const intake = data?.extra.students.history ?? [];
  const filials = data?.filials ?? [];

  return (
    <div className="cd-page">
      <header className="cd-head">
        <div>
          <h2>{greeting()}{user?.fullName ? `, ${user.fullName.split(" ")[0]}` : ""}</h2>
          <p>{data ? `${fullDate(data.range.from)} — ${fullDate(data.range.to)}: pul, öquvçilar va e’tibor talab qiladigan işlar.` : "Markazning holati bir joyda."}</p>
        </div>
        <button type="button" className="an-btn" onClick={() => void load(from, to)} disabled={loading}><RefreshCw size={16} className={loading ? "an-spin" : ""} />Yangilaş</button>
      </header>

      <div className="an-period">
        <div className="an-presets">
          {PRESETS.map((item) => <button key={item.id} type="button" className={preset === item.id ? "is-on" : ""} onClick={() => choose(item.id)}>{item.label}</button>)}
        </div>
        <div className="an-dates cd-dates">
          <DayInput aria-label="Boşlaniş sanasi" value={from} max={to} onChange={(value) => { setFrom(value); setPreset("custom"); }} />
          <span>—</span>
          <DayInput aria-label="Tugaş sanasi" value={to} min={from} onChange={(value) => { setTo(value); setPreset("custom"); }} />
        </div>
      </div>

      {error && <p role="alert" className="cd-error">{error}</p>}

      {!view ? <div className="an-skeleton" aria-busy="true" /> : (
        <div className={loading ? "an-body is-loading" : "an-body"}>
          <section className="cd-money" aria-label="Pul">
            <MoneyCard tone="green" icon={<Banknote size={20} />} label="Jami tuşum" value={som(view.income)} to="/admin/finance?tab=payments"
              sub={<>Kurs {som(view.m.course)} · kitob {som(view.m.book)}</>} />
            <MoneyCard tone={data!.debt.total > 0 ? "red" : "navy"} icon={<AlertTriangle size={20} />} label="Qarzdorlik" value={som(data!.debt.total)} to="/admin/finance?tab=debts"
              sub={data!.debt.debtors ? `${data!.debt.debtors} ta öquvçi · hozirgi holat` : "Qarzdor yöq"} />
            <MoneyCard tone={planTone} icon={<Target size={20} />} label="Reja bajarilişi" value={view.planPct === null ? "—" : view.planPct > 100 ? "100%+" : `${view.planPct}%`} to="/admin/finance?tab=groups"
              sub={view.coll.expected > 0 ? `Şu oy: ${som(view.coll.collected)} / ${som(view.coll.expected)} · oy ${monthPct}% ötdi` : "Şu oy reja yöq"} />
            <MoneyCard tone="amber" icon={<Receipt size={20} />} label="Xarajatlar" value={som(view.m.expenses)} onOpen={() => toggle("expenses")} open={drill === "expenses"}
              sub="Bosing: nimaga ketgani" />
            <MoneyCard icon={<GraduationCap size={20} />} label="O‘qituvçilar oyligi" value={som(view.m.teacherPay)} to="/admin/salaries" sub="Kelgan dars × kurs narxi ÷ 12,5 × foiz" />
            <MoneyCard icon={<HeartHandshake size={20} />} label="Support oyligi" value={som(view.m.supportPay)} to="/admin/salaries" sub="Kelmagan öquvçilar bilan ötilgan darslar" />
            <MoneyCard icon={<Users size={20} />} label="Xodimlar oyligi" value={som(view.m.payroll)} to="/admin/salaries" sub="Boşqa xodimlar" />
            <MoneyCard icon={<BookOpen size={20} />} label="Kitob sotuvi" value={som(view.m.book)} onOpen={() => toggle("books")} open={drill === "books"}
              sub={view.bookDebt === null ? "Öquvçilardan tuşgan pul" : `Öquvçilar qarzi: ${som(view.bookDebt)}`} />
            <MoneyCard icon={<Gauge size={20} />} label="KPI" value={som(view.m.kpi)} to="/admin/kpi" sub="Yozilgan mukofotlar" />
            <div className={`cd-profit${view.profit < 0 ? " is-neg" : ""}`}>
              <span className="cd-kpi-label"><TrendingUp size={16} /> Sof foyda</span>
              <strong>{som(view.profit)}</strong>
              <small>Tuşum {som(view.income)}<br />Çiqim {som(view.spend)}
                {view.m.bookCost > 0 ? ` (şundan kitob tannarxi ${som(view.m.bookCost)})` : ""}</small>
            </div>
          </section>

          {drill === "expenses" && <div className="cd-drill"><ExpensesSection from={data!.range.from} to={data!.range.to} /></div>}
          {drill === "books" && <div className="cd-drill"><BooksSection from={data!.range.from} to={data!.range.to} /></div>}

          <section className="cd-money is-people" aria-label="Öquvçilar va guruhlar">
            <MoneyCard icon={<Users size={20} />} label="Faol öquvçilar" value={String(view.active)} to="/admin/students" sub="Guruhda öqiydi · hozir" />
            <MoneyCard tone="green" icon={<ClipboardList size={20} />} label="Yangi öquvçilar" value={String(cohort?.registered ?? 0)} to="/admin/students" sub="Davrda röyxatdan ötgan" />
            <MoneyCard icon={<CalendarCheck size={20} />} label="Davomat" value={data!.attendance.rate === null ? "—" : pctText(data!.attendance.rate)} sub="Davrdagi darslarda" />
            <MoneyCard tone={view.fillPct !== null && view.fillPct < 60 ? "amber" : "navy"} icon={<UsersRound size={20} />} label="Guruhlar töldirilişi"
              value={view.fillPct === null ? "—" : `${view.fillPct}%`} to="/admin/groups" sub={daily ? `${daily.groups.active} faol · ${daily.groups.waiting} kutilayotgan` : undefined} />
          </section>

          <div className="cd-grid">
            <Card title="E’tibor talab qiladi" note="Hozir hal qilinadigan işlar">
              {attention.length === 0 ? <p className="cd-empty">Hammasi joyida: şoşilinç iş yöq.</p> : (
                <ul className="cd-attention">
                  {attention.map((item) => {
                    const content = <><span className={`cd-attn-icon is-${item.tone}`}>{item.icon}</span><span>{item.text}</span><ArrowUpRight size={16} /></>;
                    return <li key={item.text}>{item.href ? <a href={item.href}>{content}</a> : <Link to={panelPath(item.to)}>{content}</Link>}</li>;
                  })}
                </ul>
              )}
            </Card>
            <Card title="Sotuv, bugun" note="Lidlar va qöng‘iroqlar" link={{ to: "/admin/sales-overview", label: "Sotuv bölimi" }}>
              <div className="cd-sales">
                <Link to={panelPath("/admin/sales-overview")} className={`cd-sales-main${sales && (sales.due ?? 0) > 0 ? " is-due" : ""}`}>
                  <PhoneCall size={18} /><b>{sales ? sales.due ?? 0 : "—"}</b><span>ta lidga bugun qöng‘iroq qiliş kerak</span>
                </Link>
                <ul className="cd-sales-row">
                  <li><b>{sales ? sales.today.leads : "—"}</b><small>lid tuşdi</small></li>
                  <li><b>{sales ? sales.today.came : "—"}</b><small>markazga keldi</small></li>
                  <li><b>{sales ? sales.today.paid : "—"}</b><small>töladi</small></li>
                  <li><b>{sales ? sales.pool : "—"}</b><small>umumiy bazada</small></li>
                  <li className={sales && (sales.missed ?? 0) > 0 ? "is-bad" : ""}><b>{sales ? sales.missed ?? 0 : "—"}</b><small>qöng‘iroq qilinmay qoldi</small></li>
                  <li className={sales && (sales.noAnswer ?? 0) > 0 ? "is-warn" : ""}><b>{sales ? sales.noAnswer ?? 0 : "—"}</b><small>telefon kötarilmadi</small></li>
                </ul>
              </div>
            </Card>
            <Card title="Qabul voronkasi" note="Davrda: röyxatdan ötgan → test → guruh" link={{ to: "/admin/students", label: "Qabul" }}>
              {cohort ? <Funnel steps={[
                { label: "Röyxatdan ötgan", value: cohort.registered, color: C.navy },
                { label: "Test topşirgan", value: cohort.tested, color: C.blue },
                { label: "Guruhga biriktirilgan", value: cohort.grouped, color: C.green },
              ]} /> : <div className="cd-skeleton" />}
            </Card>

            {filials.length > 1 && (
              <Card title="Filiallarni solişturiş" note="Tanlangan davr böyiça. Qarz va guruhlar töldirilişi: hozirgi holat" wide>
                <div className="an-scroll">
                  <table className="an-table">
                    <thead><tr><th>Filial</th><th>Tuşum</th><th>Xarajat</th><th>Foyda</th><th>Yangi öquvçi</th><th>Davomat</th><th>Qarzdorlik</th><th>Töldirilişi</th></tr></thead>
                    <tbody>{filials.map((f) => (
                      <tr key={f.id}>
                        <td>{f.name}</td>
                        <td>{som(f.income)}</td>
                        <td>{som(f.expenses)}</td>
                        <td className={(f.profit ?? 0) < 0 ? "an-neg" : "an-pos"}>{f.profit === undefined ? "—" : som(f.profit)}</td>
                        <td>{f.students} ta</td>
                        <td>{pctText(f.attendanceRate)}</td>
                        <td>{som(f.debt)}{f.debtors > 0 && <em> · {f.debtors} ta</em>}</td>
                        <td>{f.filled} / {f.seats} <em>{pctText(f.seats > 0 ? share(f.filled, f.seats) : null)}</em></td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              </Card>
            )}

            <Card title="Yangi öquvçilar" note="Oxirgi 12 oyda röyxatdan ötganlar" wide>
              {intake.length === 0 ? <p className="cd-empty">Ma’lumot yöq.</p> : (
                <Columns height={200} every={1} format={(v) => String(Math.round(v))}
                  items={intake.map((row) => ({ label: monthName(row.month), tip: `${monthName(row.month)}: ${row.count} ta`, parts: [{ key: "n", name: "Yangi öquvçi", value: row.count, color: C.navy }] }))} />
              )}
            </Card>
          </div>
          <p className="cd-foot"><Wallet size={14} /> Tuşumlar, qarzdorlar va guruhlar ro‘yxati: kartani bosing.</p>
        </div>
      )}
    </div>
  );
}
