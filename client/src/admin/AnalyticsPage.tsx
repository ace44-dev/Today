import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { usePaymentMethods } from "../lib/paymentMethods";
import { ArrowDownRight, ArrowUpRight, BookMarked, CalendarCheck, Download, GraduationCap, LayoutGrid, Minus, RefreshCw, Users, Wallet, Banknote, TrendingUp, Percent, AlertTriangle, Package, Clock, Receipt, UserPlus, ClipboardList } from "lucide-react";
import { getAnalytics, type Analytics } from "../services/academicApi";
import { downloadCsv, money } from "./ui";
import { AreaChart, Columns, Donut, Funnel, Num, Ring, Shares } from "./analytics-charts";
import { compact, pctText, share } from "./analytics-utils";
import "./analytics.css";

type TabId = "overview" | "finance" | "students" | "learning" | "books";
const TABS: { id: TabId; label: string; icon: ReactNode }[] = [
  { id: "overview", label: "Umumiy", icon: <LayoutGrid size={16} /> },
  { id: "finance", label: "Moliya", icon: <Wallet size={16} /> },
  { id: "students", label: "Öquvçilar", icon: <Users size={16} /> },
  { id: "learning", label: "Öquv jarayoni", icon: <CalendarCheck size={16} /> },
  { id: "books", label: "Kitoblar", icon: <BookMarked size={16} /> },
];

/** Mahalliy sana (UTC emas): tunda ham to'g'ri kun. */
const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const shift = (days: number) => { const d = new Date(); d.setDate(d.getDate() - days); return iso(d); };
const PRESETS: { id: string; label: string; from: () => string }[] = [
  { id: "today", label: "Bugun", from: () => iso(new Date()) },
  { id: "7", label: "7 kun", from: () => shift(6) },
  { id: "30", label: "30 kun", from: () => shift(29) },
  { id: "90", label: "3 oy", from: () => shift(89) },
  { id: "365", label: "1 yil", from: () => shift(364) },
];

const MONTHS = ["yan", "fev", "mar", "apr", "may", "iyun", "iyul", "avg", "sen", "okt", "noy", "dek"];
const WEEKDAYS = ["Du", "Se", "Çor", "Pay", "Ju", "Şa", "Yak"];
const dayLabel = (value: string) => `${Number(value.slice(8, 10))} ${MONTHS[Number(value.slice(5, 7)) - 1]}`;
const fullDate = (value: string) => `${value.slice(8, 10)}.${value.slice(5, 7)}.${value.slice(0, 4)}`;
const monthLabel = (value: string) => `${MONTHS[Number(value.slice(5, 7)) - 1]} ${value.slice(2, 4)}`;
const bucketLabel = (value: string, grain: Analytics["range"]["grain"]) => (grain === "month" ? monthLabel(value) : dayLabel(value));
const som = (value: number) => `${compact(value)} söm`;
const num = (value: number) => String(Math.round(value));
const ta = (value: number) => `${Math.round(value)} ta`;
const grade = (value: number | null) => (value === null ? "—" : String(value).replace(".", ","));

const STATUS: Record<string, string> = { grouped: "Guruhga biriktirilgan", tested: "Test topşirgan", testing: "Imtihonda", waiting: "Imtihon kutmoqda", registered: "Röyxatda" };
const BOOK_STATUS: Record<string, string> = { new: "Yangi", accepted: "Qabul qilingan", printing: "Çop etilmoqda", ready: "Tayyor", delivering: "Yetkazilmoqda", delivered: "Yetkazildi", cancelled: "Bekor qilingan" };
const ROLE: Record<string, string> = { superadmin: "Superadmin", manager: "Menejer", teacher: "Öqituvçi", examiner: "Examiner", author: "Savol tuzuvçi", publisher: "Naşriyot", yurist: "Yurist", accountant: "Buxgalter", warehouse: "Ombor", branch: "Filial", tablet: "Planşet", student: "Öquvçi" };
const C = { navy: "#0f1b33", green: "#1f9d6a", gray: "#b9c3d6", amber: "#d9a441", red: "#c8553d", blue: "#4a78c2", teal: "#2a9d8f" };
const PALETTE = [C.navy, C.green, C.blue, C.amber, C.teal, C.red, C.gray];

function Delta({ now, prev, unit = "%", invert = false }: { now: number | null; prev: number | null; unit?: "%" | "pp"; invert?: boolean }) {
  if (now === null || prev === null || (unit === "%" && prev === 0)) return <span className="an-delta is-flat"><Minus size={13} />Taqqoslaş yöq</span>;
  const diff = unit === "%" ? ((now - prev) / prev) * 100 : now - prev;
  const value = Math.round(diff * 10) / 10;
  if (value === 0) return <span className="an-delta is-flat"><Minus size={13} />Özgarmagan</span>;
  const good = invert ? value < 0 : value > 0;
  const Icon = value > 0 ? ArrowUpRight : ArrowDownRight;
  return <span className={`an-delta ${good ? "is-good" : "is-bad"}`}><Icon size={14} />{value > 0 ? "+" : ""}{String(value).replace(".", ",")}{unit === "%" ? "%" : " pp"}</span>;
}

type Tone = "green" | "red" | "amber" | "navy";
function Kpi({ icon, label, value, format = num, text, hint, delta, tone = "navy" }: { icon: ReactNode; label: string; value?: number; format?: (value: number) => string; text?: string; hint?: ReactNode; delta?: ReactNode; tone?: Tone }) {
  return (
    <div className={`an-kpi is-${tone}`}>
      <div className="an-kpi-top"><span className="an-chip">{icon}</span><span className="an-kpi-label">{label}</span></div>
      <strong className="an-kpi-value">{value === undefined ? text : <Num value={value} format={format} />}</strong>
      <span className="an-kpi-foot">{delta}{hint && <small>{hint}</small>}</span>
    </div>
  );
}

function Card({ title, note, right, children, wide }: { title: string; note?: ReactNode; right?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <section className={`an-card${wide ? " is-wide" : ""}`}>
      <div className="an-card-head"><div><h3>{title}</h3>{note && <p>{note}</p>}</div>{right}</div>
      {children}
    </section>
  );
}
const Empty = ({ text = "Bu davrda ma’lumot yöq." }: { text?: string }) => <p className="an-empty">{text}</p>;
const Legend = ({ items }: { items: [string, string][] }) => <div className="an-legend">{items.map(([name, color]) => <span key={name}><i style={{ background: color }} />{name}</span>)}</div>;
const grainNote = (g: Analytics["range"]["grain"]) => (g === "day" ? "Kunlar böyiça" : g === "week" ? "Haftalar böyiça" : "Oylar böyiça");
const countRows = (rows: { label: string; count: number }[], map?: Record<string, string>) => rows.map((r) => ({ label: map?.[r.label] ?? r.label, value: r.count }));

export default function AnalyticsPage() {
  const { label: methodLabel } = usePaymentMethods();
  const [selectedTab, setTab] = useState<TabId>("overview");
  const [preset, setPreset] = useState("30");
  const [from, setFrom] = useState(shift(29));
  const [to, setTo] = useState(iso(new Date()));
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (start: string, end: string) => {
    if (start > end) { setError("Boşlaniş sanasi tugaş sanasidan keyin bölişi mumkin emas."); return; }
    setLoading(true); setError("");
    try { setData(await getAnalytics(start, end)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Analitikani yuklab bölmadi."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(from, to); }, [from, to, load]);

  function choose(id: string) {
    const item = PRESETS.find((p) => p.id === id);
    if (!item) return;
    setPreset(id); setFrom(item.from()); setTo(iso(new Date()));
  }

  const view = useMemo(() => {
    if (!data) return null;
    const m = data.money;
    const income = m.course + m.book;
    const prevIncome = m.prev.course + m.prev.book;
    // Xodimlarga: shu davrdagi oylik ulushi + yozilgan KPI. Sof natija ularni ham ayiradi.
    const staff = m.payroll + m.kpi;
    const prevStaff = m.prev.payroll + m.prev.kpi;
    const spend = m.expenses + staff;
    return { income, prevIncome, staff, prevStaff, spend, profit: income - spend, prevProfit: prevIncome - (m.prev.expenses + prevStaff) };
  }, [data]);

  // Bir nechta filial ko'rinib turganda (Barcha filiallar) filiallar solishtiruvi va kitob bo'limi bor.
  // Bitta filial tanlanganda kitob to'lovlari/buyurtmalari markaziy hisoblanadi va filial kesimida bo'sh bo'ladi.
  const multi = !data || (data.filials?.length ?? 0) > 1;
  const tabs = multi ? TABS : TABS.filter((item) => item.id !== "books");
  const tab: TabId = tabs.some((item) => item.id === selectedTab) ? selectedTab : "overview";

  function exportCsv() {
    if (!data || !view) return;
    const name = `analitika-${tab}-${data.range.from}_${data.range.to}.csv`;
    const m = data.money, x = data.extra;
    const sharesOf = (title: string, rows: { label: string; v: number }[]) => { const t = rows.reduce((s, r) => s + r.v, 0); return rows.map((r) => [title, r.label, r.v, share(r.v, t)]); };
    if (tab === "overview" || tab === "finance") {
      downloadCsv(name, ["Bölim", "Nomi", "Qiymat", "Uluş %"], [
        ["Tuşum tarkibi", "Kurs tölovlari", m.course, share(m.course, view.income)],
        ["Tuşum tarkibi", "Kitob tölovlari", m.book, share(m.book, view.income)],
        ["Jami", "Xarajat", m.expenses, ""], ["Jami", "Xodim oyligi", m.payroll, ""], ["Jami", "KPI", m.kpi, ""], ["Jami", "Sof natija", view.profit, ""], ["Jami", "Qarzdorlik", data.debt.total, ""],
        ...sharesOf("Kurs: fanlar", m.bySubject.map((r) => ({ label: r.label, v: r.amount }))),
        ...sharesOf("Kurs: tölov usuli", m.byMethod.map((r) => ({ label: methodLabel(r.method), v: r.amount }))),
        ...sharesOf("Kurs: guruhlar", x.money.topGroups.map((r) => ({ label: r.label, v: r.amount }))),
        ...sharesOf("Kitob: filiallar", m.byBranch.map((r) => ({ label: r.label, v: r.amount }))),
        ...sharesOf("Xarajat: kategoriya", m.byCategory.map((r) => ({ label: r.label, v: r.amount }))),
        ...x.money.history.map((r) => ["12 oy: " + r.month, "Kurs / Kitob / Xarajat / Xodimlar", `${r.course} / ${r.book} / ${r.expenses} / ${r.payroll + r.kpi}`, ""]),
        ...m.series.map((r) => ["Dinamika " + r.date, "Kurs / Kitob / Xarajat / Xodimlar", `${r.course} / ${r.book} / ${r.expenses} / ${r.payroll + r.kpi}`, ""]),
      ]);
    } else if (tab === "students") {
      downloadCsv(name, ["Bölim", "Nomi", "Soni", "Uluş %"], [
        ["Yangi öquvçilar", "Jami", data.students.now, ""],
        ...sharesOf("Manba", data.students.bySource.map((r) => ({ label: r.label, v: r.count }))),
        ...sharesOf("Sinf", data.students.bySchool.map((r) => ({ label: r.label, v: r.count }))),
        ...sharesOf("Holat", data.students.byStatus.map((r) => ({ label: STATUS[r.label] ?? r.label, v: r.count }))),
        ...sharesOf("Tuman", x.students.byDistrict.map((r) => ({ label: r.label, v: r.count }))),
        ...sharesOf("Fan", x.students.bySubject.map((r) => ({ label: r.label, v: r.count }))),
        ...sharesOf("Maqsad", x.students.byGoal.map((r) => ({ label: r.label, v: r.count }))),
        ...x.students.exams.map((r) => ["Imtihon örtaça %", r.label, r.percent, ""]),
        ...data.applications.byCourse.map((r) => ["Ariza: kurs", r.label, r.count, ""]),
      ]);
    } else if (tab === "learning") {
      downloadCsv(name, ["Bölim", "Nomi", "Yozuv", "Kelgan", "Davomat %", "Örtaça baho"], [
        ...data.attendance.byGroup.map((r) => ["Guruh", r.label, r.total, r.present, share(r.present, r.total), r.grade ?? ""]),
        ...x.learning.byTeacher.map((r) => ["Öqituvçi", r.label, r.total, r.present, share(r.present, r.total), r.grade ?? ""]),
        ...x.learning.atRisk.map((r) => ["Xavf ostida", `${r.label} (${r.group})`, r.total, r.total - r.absent, "", ""]),
      ]);
    } else {
      downloadCsv(name, ["Bölim", "Nomi", "Soni", "Summa", "Tölangan"], [
        ...data.books.byStatus.map((r) => ["Buyurtma holati", BOOK_STATUS[r.label] ?? r.label, r.count, r.total, r.paid]),
        ...x.books.byBranch.map((r) => ["Filial buyurtmalari", r.label, r.count, r.total, r.paid]),
        ...data.books.top.map((r) => ["Eng köp buyurtma", r.label, r.count, r.amount, ""]),
        ...data.books.debtByBranch.map((r) => ["Filial qarzi", r.label, r.count, r.amount, ""]),
      ]);
    }
  }

  return (
    <div className="an-page">
      <header className="an-head">
        <div>
          <h2>Analitika <span className="an-live"><i />Live</span></h2>
          <p>{data ? `${fullDate(data.range.from)} — ${fullDate(data.range.to)} · ${data.range.days} kun · taqqoslaş: oldingi ${data.range.days} kun` : "Markaz böyiça barça körsatkiçlar bir joyda."}</p>
        </div>
        <div className="an-head-actions">
          <button type="button" className="an-btn" onClick={() => void load(from, to)} disabled={loading}><RefreshCw size={16} className={loading ? "an-spin" : ""} />Yangilaş</button>
          <button type="button" className="an-btn" onClick={exportCsv} disabled={!data}><Download size={16} />CSV</button>
        </div>
      </header>

      <div className="an-tabs" role="tablist" aria-label="Analitika bölimlari">
        {tabs.map((item) => <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} className={tab === item.id ? "is-on" : ""} onClick={() => setTab(item.id)}>{item.icon}{item.label}</button>)}
      </div>

      <div className="an-period">
        <span className="an-period-label">DAVR</span>
        <div className="an-presets">
          {PRESETS.map((item) => <button key={item.id} type="button" className={preset === item.id ? "is-on" : ""} onClick={() => choose(item.id)}>{item.label}</button>)}
          <button type="button" className={preset === "custom" ? "is-on" : ""} onClick={() => setPreset("custom")}>Maxsus</button>
        </div>
        <div className="an-dates">
          <input type="date" aria-label="Boşlaniş sanasi" value={from} max={to} onChange={(e) => { setFrom(e.target.value); setPreset("custom"); }} />
          <span>—</span>
          <input type="date" aria-label="Tugaş sanasi" value={to} min={from} onChange={(e) => { setTo(e.target.value); setPreset("custom"); }} />
        </div>
      </div>
      {error && <p role="alert" className="an-error">{error}</p>}
      {data && !multi && <p className="an-note">Bitta filial ko‘rsatilmoqda. Kitob to‘lovlari va buyurtmalari markaziy hisoblanadi, shuning uchun filial kesimida ko‘rsatilmaydi.</p>}

      {!data || !view ? (
        <div className="an-skeleton" aria-busy="true" />
      ) : (
        <div key={`${tab}|${data.range.from}|${data.range.to}`} className={`an-body${loading ? " is-loading" : ""}`}>
          {tab === "overview" && <OverviewTab data={data} view={view} multi={multi} />}
          {tab === "finance" && <FinanceTab data={data} view={view} multi={multi} />}
          {tab === "students" && <StudentsTab data={data} />}
          {tab === "learning" && <LearningTab data={data} />}
          {tab === "books" && <BooksTab data={data} />}
        </div>
      )}
    </div>
  );
}

type View = { income: number; prevIncome: number; staff: number; prevStaff: number; spend: number; profit: number; prevProfit: number };
const moneySeries = (data: Analytics) => ({
  labels: data.money.series.map((r) => bucketLabel(r.date, data.range.grain)),
  course: data.money.series.map((r) => r.course),
  book: data.money.series.map((r) => r.book),
  expenses: data.money.series.map((r) => r.expenses),
  staff: data.money.series.map((r) => r.payroll + r.kpi),
});
const profitText = (v: number) => `${v < 0 ? "−" : ""}${som(Math.abs(v))}`;

function ShareDonut({ data, view, size = 184 }: { data: Analytics; view: View; size?: number }) {
  const m = data.money;
  if (view.income === 0) return <Empty text="Bu davrda tuşum yöq." />;
  return <Donut size={size} format={som} parts={[{ label: "Kurs tölovlari", value: m.course, color: C.navy }, { label: "Kitob tölovlari", value: m.book, color: C.green }]}
    center={<><small>Jami</small><strong>{compact(view.income)}</strong></>} />;
}

function OverviewTab({ data, view, multi }: { data: Analytics; view: View; multi: boolean }) {
  const m = data.money, a = data.attendance, ms = moneySeries(data), x = data.extra;
  const cohort = x.students.cohort;
  return (
    <>
      <div className="an-kpis">
        <Kpi icon={<Banknote size={18} />} label="Jami tuşum" value={view.income} format={som} hint={`${m.payments} ta kurs tölovi`} delta={<Delta now={view.income} prev={view.prevIncome} />} tone="green" />
        <Kpi icon={<TrendingUp size={18} />} label="Sof natija" value={view.profit} format={profitText} hint="Tuşum − xarajat − xodimlarga" delta={<Delta now={view.profit} prev={view.prevProfit} />} tone={view.profit < 0 ? "red" : "green"} />
        <Kpi icon={<GraduationCap size={18} />} label="Yangi öquvçilar" value={data.students.now} delta={<Delta now={data.students.now} prev={data.students.prev} />} />
        <Kpi icon={<Percent size={18} />} label="Davomat" text={pctText(a.rate)} hint={`${a.total} ta yozuv`} delta={<Delta unit="pp" now={a.rate} prev={a.prevRate} />} />
        <Kpi icon={<AlertTriangle size={18} />} label="Qarzdorlik" value={data.debt.total} format={som} hint={`${data.debt.debtors} ta öquvçi`} tone={data.debt.total > 0 ? "red" : "navy"} />
        {multi && <Kpi icon={<Package size={18} />} label="Kitob tuşumi" value={m.book} format={som} delta={<Delta now={m.book} prev={m.prev.book} />} />}
      </div>
      {(data.filials?.length ?? 0) > 1 && (
        <Card title="Filiallar solişturuvi" note="Tanlangan davr böyiça. Qarz va guruhlar töldirilişi — hozirgi holat" wide>
          <table className="an-table">
            <thead><tr><th>Filial</th><th>Tuşum</th><th>Xarajat</th><th>Yangi öquvçi</th><th>Davomat</th><th>Qarzdorlik</th><th>Guruhlar töldirilişi</th></tr></thead>
            <tbody>{data.filials!.map((f) => (
              <tr key={f.id}>
                <td>{f.name}</td>
                <td>{som(f.income)}</td>
                <td>{som(f.expenses)}</td>
                <td>{f.students} ta</td>
                <td>{pctText(f.attendanceRate)}</td>
                <td>{som(f.debt)}{f.debtors > 0 && <em> · {f.debtors} ta</em>}</td>
                <td>{f.filled} / {f.seats} <em>{pctText(f.seats > 0 ? share(f.filled, f.seats) : null)} · {f.groups} guruh</em></td>
              </tr>
            ))}</tbody>
          </table>
        </Card>
      )}
      {multi ? (
        <div className="an-grid is-2-1">
          <Card title="Tuşum dinamikasi" note={grainNote(data.range.grain)} right={<Legend items={[["Kurs", C.navy], ["Kitob", C.green], ["Xarajat", C.gray], ["Xodimlar", C.amber]]} />}>
            <AreaChart labels={ms.labels} series={[{ name: "Kurs", color: C.navy, values: ms.course, area: true }, { name: "Kitob", color: C.green, values: ms.book, area: true }, { name: "Xarajat", color: C.gray, values: ms.expenses }, { name: "Xodimlar", color: C.amber, values: ms.staff }]} />
          </Card>
          <Card title="Tuşum tarkibi" note="Kurs va kitob uluşi"><ShareDonut data={data} view={view} size={160} /></Card>
        </div>
      ) : (
        <Card title="Tuşum dinamikasi" note={grainNote(data.range.grain)} wide right={<Legend items={[["Kurs", C.navy], ["Xarajat", C.gray], ["Xodimlar", C.amber]]} />}>
          <AreaChart labels={ms.labels} series={[{ name: "Kurs", color: C.navy, values: ms.course, area: true }, { name: "Xarajat", color: C.gray, values: ms.expenses }, { name: "Xodimlar", color: C.amber, values: ms.staff }]} />
        </Card>
      )}
      <div className="an-grid is-3">
        <Card title="Qabul voronkasi" note="Röyxatdan ötgan → imtihon → guruh">
          <Funnel steps={[{ label: "Röyxatdan ötgan", value: cohort.registered, color: C.navy }, { label: "Test topşirgan", value: cohort.tested, color: C.blue }, { label: "Guruhga biriktirilgan", value: cohort.grouped, color: C.green }]} />
        </Card>
        <Card title="Yangi öquvçilar" note={grainNote(data.range.grain)}>
          <AreaChart height={200} labels={data.students.series.map((r) => bucketLabel(r.date, data.range.grain))} format={num} series={[{ name: "Yangi öquvçi", color: C.green, values: data.students.series.map((r) => r.count), area: true }]} />
        </Card>
        <Card title="Jamoa" note="Tizim foydalanuvçilari"><Shares format={ta} rows={countRows(x.team.usersByRole, ROLE)} /></Card>
      </div>
    </>
  );
}

function FinanceTab({ data, view, multi }: { data: Analytics; view: View; multi: boolean }) {
  const { label: methodLabel } = usePaymentMethods();
  const m = data.money, x = data.extra.money, ms = moneySeries(data);
  const cumulative = ms.course.reduce<number[]>((list, v, i) => [...list, (list[i - 1] ?? 0) + v + ms.book[i]], []);
  const coll = x.collection;
  const collPct = coll.expected > 0 ? Math.min(100, Math.round((coll.collected / coll.expected) * 1000) / 10) : 0;
  const debtTotal = x.debtBuckets.reduce((s, r) => s + r.amount, 0);
  const bookPct = view.income > 0 ? Math.round((100 - share(m.course, view.income)) * 10) / 10 : 0;
  return (
    <>
      <div className="an-kpis">
        <Kpi icon={<Banknote size={18} />} label="Jami tuşum" value={view.income} format={som} hint={money(view.income)} delta={<Delta now={view.income} prev={view.prevIncome} />} tone="green" />
        <Kpi icon={<GraduationCap size={18} />} label="Kurs tölovlari" value={m.course} format={som} hint={`${pctText(share(m.course, view.income))} · ${m.payments} ta`} delta={<Delta now={m.course} prev={m.prev.course} />} />
        {multi && <Kpi icon={<BookMarked size={18} />} label="Kitob tölovlari" value={m.book} format={som} hint={`${pctText(bookPct)} tushumdan`} delta={<Delta now={m.book} prev={m.prev.book} />} />}
        <Kpi icon={<Receipt size={18} />} label="Xarajat" value={m.expenses} format={som} hint={view.income > 0 ? `${pctText(share(m.expenses, view.income))} tushumdan` : undefined} delta={<Delta now={m.expenses} prev={m.prev.expenses} invert />} />
        <Kpi icon={<Users size={18} />} label="Xodimlarga" value={view.staff} format={som} hint={`oylik ${som(m.payroll)} + KPI ${som(m.kpi)}`} delta={<Delta now={view.staff} prev={view.prevStaff} invert />} />
        <Kpi icon={<TrendingUp size={18} />} label="Sof natija" hint="tuşum − xarajat − xodimlarga" value={view.profit} format={profitText} delta={<Delta now={view.profit} prev={view.prevProfit} />} tone={view.profit < 0 ? "red" : "green"} />
        <Kpi icon={<AlertTriangle size={18} />} label="Umumiy qarzdorlik" value={data.debt.total} format={som} hint={`${data.debt.debtors} ta öquvçi · hozir`} tone={data.debt.total > 0 ? "red" : "navy"} />
        <Kpi icon={<Wallet size={18} />} label="Örtaça tölov" value={x.avgPayment} format={som} hint={`Eng kattasi: ${som(x.maxPayment)}`} />
        <Kpi icon={<Percent size={18} />} label="Jami xarajat / tuşum" text={view.income > 0 ? pctText(share(view.spend, view.income)) : "—"} hint="Xarajat + xodimlar. Past bölgani yaxşi" tone={view.spend > view.income ? "red" : "navy"} />
      </div>

      <Card title="Tuşum va xarajat dinamikasi" note={grainNote(data.range.grain)} wide right={<Legend items={multi ? [["Kurs", C.navy], ["Kitob", C.green], ["Xarajat", C.gray], ["Xodimlar", C.amber]] : [["Kurs", C.navy], ["Xarajat", C.gray], ["Xodimlar", C.amber]]} />}>
        <AreaChart height={280} labels={ms.labels} series={[{ name: "Kurs", color: C.navy, values: ms.course, area: true }, ...(multi ? [{ name: "Kitob", color: C.green, values: ms.book, area: true }] : []), { name: "Xarajat", color: C.gray, values: ms.expenses }, { name: "Xodimlar", color: C.amber, values: ms.staff }]} />
      </Card>

      <div className="an-grid">
        <Card title="Jamlanma tuşum" note="Davr boşidan ösib boruvçi jami"><AreaChart height={220} labels={ms.labels} series={[{ name: "Jami", color: C.green, values: cumulative, area: true }]} /></Card>
        <Card title="Oxirgi 12 oy" note="Oylik kurs va kitob tuşumi" right={<Legend items={[["Kurs", C.navy], ["Kitob", C.green]]} />}>
          <Columns height={220} every={2} items={x.history.map((r) => ({ label: monthLabel(r.month), parts: [{ key: "c", name: "Kurs", value: r.course, color: C.navy }, { key: "b", name: "Kitob", value: r.book, color: C.green }] }))} />
        </Card>
        <Card title="Şu oy yiğilişi" note="Kutilgan tölov va undirilgani">
          {coll.expected === 0 ? <Empty text="Kutilgan tölov yöq." /> : <Ring value={collPct} label="Yiğilgan" sub={<>{som(coll.collected)} / {som(coll.expected)}</>} color={collPct < 50 ? C.amber : C.green} />}
        </Card>
        <Card title="Tölov hajmi taqsimoti" note="Bitta tölov summasi böyiça (soni)">
          {x.sizes.length === 0 ? <Empty /> : <Columns height={200} format={num} every={1} items={x.sizes.map((r) => ({ label: r.label, tip: `${r.label}\n${r.count} ta · ${money(r.amount)}`, parts: [{ key: "n", name: "Tölovlar", value: r.count, color: C.navy }] }))} />}
        </Card>
        <Card title="Hafta kunlari böyiça tuşum" note="Qaysi kuni köproq tölanadi" right={<Legend items={[["Kurs", C.navy], ["Kitob", C.green]]} />}>
          {x.byWeekday.length === 0 ? <Empty /> : <Columns height={200} every={1} items={x.byWeekday.map((r) => ({ label: WEEKDAYS[r.dow - 1], parts: [{ key: "c", name: "Kurs", value: r.course, color: C.navy }, { key: "b", name: "Kitob", value: r.book, color: C.green }] }))} />}
        </Card>
        <Card title="Qarzdorlik tarkibi" note={`Jami ${som(debtTotal)} · qarz summasi böyiça`}><Shares rows={x.debtBuckets.map((r) => ({ label: r.label, value: r.amount, extra: `${r.count} ta` }))} empty="Qarzdorlik yöq." format={som} /></Card>
      </div>

      <div className="an-grid">
        <Card title="Kurs: fanlar böyiça"><Shares format={som} rows={m.bySubject.map((r) => ({ label: r.label, value: r.amount, extra: `${r.count} ta` }))} /></Card>
        <Card title="Kurs: guruhlar böyiça" note="Eng köp tölov tuşgan guruhlar"><Shares format={som} rows={x.topGroups.map((r) => ({ label: r.label, value: r.amount, extra: `${r.count} ta` }))} /></Card>
        <Card title="Tölov usullari"><Donut size={150} thickness={20} format={som} parts={m.byMethod.map((r, i) => ({ label: methodLabel(r.method), value: r.amount, color: PALETTE[i % PALETTE.length], sub: `${r.count} ta` }))} /></Card>
        <Card title="Xarajatlar: kategoriya" wide><Donut size={150} thickness={20} format={som} parts={m.byCategory.map((r, i) => ({ label: r.label, value: r.amount, color: PALETTE[i % PALETTE.length], sub: `${r.count} ta` }))} /></Card>
      </div>
    </>
  );
}

function StudentsTab({ data }: { data: Analytics }) {
  const s = data.students, x = data.extra.students, ap = data.extra.applications;
  const total = s.byStatus.reduce((sum, row) => sum + row.count, 0);
  const grouped = s.byStatus.find((row) => row.label === "grouped")?.count ?? 0;
  return (
    <>
      <div className="an-kpis">
        <Kpi icon={<UserPlus size={18} />} label="Yangi röyxatdan ötganlar" value={s.now} delta={<Delta now={s.now} prev={s.prev} />} tone="green" />
        <Kpi icon={<ClipboardList size={18} />} label="Yangi arizalar (sayt)" value={data.applications.now} delta={<Delta now={data.applications.now} prev={data.applications.prev} />} />
        <Kpi icon={<GraduationCap size={18} />} label="Guruhda öqiydiganlar" value={grouped} hint={`Jami röyxatda ${total} ta · hozir`} />
        <Kpi icon={<Percent size={18} />} label="Guruhga ötiş" text={pctText(total > 0 ? share(grouped, total) : null)} hint="Röyxatdagilardan" />
      </div>
      <div className="an-grid">
        <Card title="Oxirgi 12 oy" note="Oylik yangi öquvçilar">
          <Columns height={200} format={num} every={2} items={x.history.map((r) => ({ label: monthLabel(r.month), parts: [{ key: "n", name: "Yangi öquvçi", value: r.count, color: C.green }] }))} />
        </Card>
        <Card title="Manbalar samaradorligi" note="Neçta kelgan va guruhga ötgan">
          {x.sourceConv.length === 0 ? <Empty /> : <ul className="an-table-list is-3">{x.sourceConv.map((r) => <li key={r.label}><span>{r.label}</span><b>{r.count} ta</b><em>{pctText(share(r.grouped, r.count))} guruhda</em></li>)}</ul>}
        </Card>
        <Card title="Imtihon natijalari" note="Fanlar böyiça örtaça ball">
          {x.exams.length === 0 ? <Empty /> : <ul className="an-shares">{x.exams.map((r, i) => <li key={r.label}><div><span>{r.label}<small>{r.count} ta test</small></span><b>{r.percent}%</b></div><i><u style={{ width: `${r.percent}%`, "--i": i } as CSSProperties} /></i></li>)}</ul>}
        </Card>
        <Card title="Sayt arizalari" note="Kurslar böyiça va qabul uluşi">
          {data.applications.byCourse.length === 0 ? <Empty text="Bu davrda ariza yöq." /> : <ul className="an-table-list is-3">{data.applications.byCourse.map((r) => <li key={r.label}><span>{r.label}</span><b>{r.count} ta</b><em>{pctText(share(r.accepted, r.count))} qabul</em></li>)}</ul>}
          {ap.byStatus.length > 0 && <div className="an-sub"><Shares format={ta} rows={countRows(ap.byStatus)} /></div>}
        </Card>
        <Card title="Qayerdan eşitgan"><Shares format={ta} rows={countRows(s.bySource)} /></Card>
        <Card title="Hozirgi holat" note="Barça röyxatdagilar"><Donut size={150} thickness={20} parts={s.byStatus.map((r, i) => ({ label: STATUS[r.label] ?? r.label, value: r.count, color: PALETTE[i % PALETTE.length] }))} /></Card>
        <Card title="Qiziqqan fanlar"><Shares format={ta} rows={countRows(x.bySubject)} /></Card>
        <Card title="Maqsadlar"><Shares format={ta} rows={countRows(x.byGoal)} /></Card>
        <Card title="Tumanlar"><Shares format={ta} rows={countRows(x.byDistrict)} /></Card>
        <Card title="Sinf böyiça"><Shares format={ta} rows={countRows(s.bySchool)} /></Card>
        <Card title="Öqiş tili"><Shares format={ta} rows={countRows(x.byMedium)} /></Card>
        <Card title="Qulay vaqt"><Shares format={ta} rows={countRows(x.byTime)} empty="Vaqt tanlanmagan." /></Card>
      </div>
    </>
  );
}

function LearningTab({ data }: { data: Analytics }) {
  const a = data.attendance, x = data.extra.learning;
  const rate = (r: { total: number; present: number }) => (r.total > 0 ? share(r.present, r.total) : 0);
  const groups = [...a.byGroup].sort((p, q) => rate(q) - rate(p));
  const seats = data.groups.reduce((sum, g) => sum + g.capacity, 0);
  const filled = data.groups.reduce((sum, g) => sum + g.filled, 0);
  return (
    <>
      <div className="an-kpis">
        <Kpi icon={<Percent size={18} />} label="Davomat" text={pctText(a.rate)} hint={`${a.total} ta yozuv`} delta={<Delta unit="pp" now={a.rate} prev={a.prevRate} />} tone="green" />
        <Kpi icon={<CalendarCheck size={18} />} label="Ötilgan darslar" value={x.lessons} hint="Jurnalga yozilgan" />
        <Kpi icon={<GraduationCap size={18} />} label="Örtaça baho (dars)" text={grade(a.grades.lesson)} delta={<Delta unit="pp" now={a.grades.lesson} prev={a.grades.prevLesson} />} />
        <Kpi icon={<ClipboardList size={18} />} label="Uy vazifasi" text={grade(a.grades.homework)} hint="Örtaça baho" />
        <Kpi icon={<Users size={18} />} label="Xulq" text={grade(a.grades.conduct)} hint="Örtaça baho" />
        <Kpi icon={<AlertTriangle size={18} />} label="Kelmaganlar" value={a.absent} hint={`${pctText(share(a.absent, a.total))} yozuvlardan`} tone={a.absent > 0 ? "amber" : "navy"} />
        <Kpi icon={<Users size={18} />} label="Guruhlar tölişi" text={pctText(seats > 0 ? share(filled, seats) : null)} hint={`${filled} / ${seats} örin · hozir`} />
      </div>
      <div className="an-grid is-2-1">
        <Card title="Davomat dinamikasi" note="Kelgan öquvçilar uluşi, %">
          {a.series.every((r) => r.total === 0) ? <Empty text="Bu davrda dars yozuvlari yöq." /> :
            <AreaChart height={240} format={(v) => `${Math.round(v)}%`} labels={a.series.map((r) => bucketLabel(r.date, data.range.grain))} series={[{ name: "Davomat", color: C.green, values: a.series.map((r) => rate(r)), area: true }]} />}
        </Card>
        <Card title="Davomat tarkibi">
          <Donut size={150} thickness={20} format={ta} center={<><small>Davomat</small><strong>{pctText(a.rate)}</strong></>} parts={[{ label: "Keldi", value: a.present, color: C.green }, { label: "Keçikdi", value: a.late, color: C.amber }, { label: "Kelmadi", value: a.absent, color: C.red }]} />
        </Card>
      </div>
      <div className="an-grid">
        <Card title="Hafta kunlari böyiça davomat" note="Qaysi kuni köproq kelişadi, %">
          {x.byWeekday.length === 0 ? <Empty /> : <Columns height={200} max={100} every={1} format={(v) => `${Math.round(v)}%`} items={x.byWeekday.map((r) => ({ label: WEEKDAYS[r.dow - 1], tip: `${WEEKDAYS[r.dow - 1]}: ${rate(r)}% (${r.present}/${r.total})`, parts: [{ key: "r", name: "Davomat", value: rate(r), color: C.green }] }))} />}
        </Card>
        <Card title="Baholar taqsimoti" note="Darsdagi baholar soni">
          {x.gradeDist.length === 0 ? <Empty /> : <Columns height={200} every={1} format={num} items={x.gradeDist.map((r) => ({ label: `${r.grade} baho`, tip: `${r.grade} baho: ${r.count} ta`, parts: [{ key: "g", name: "Soni", value: r.count, color: r.grade >= 4 ? C.green : r.grade === 3 ? C.amber : C.red }] }))} />}
        </Card>
        <Card title="Öqituvçilar kesimida" note="Darslar, davomat va örtaça baho" wide>
          {x.byTeacher.length === 0 ? <Empty /> : (
            <table className="an-table"><thead><tr><th>Öqituvçi</th><th>Dars</th><th>Davomat</th><th>Baho</th></tr></thead>
              <tbody>{x.byTeacher.map((t) => <tr key={t.label}><td>{t.label}</td><td>{t.lessons}</td><td><span className="an-meter"><u style={{ width: `${rate(t)}%`, background: rate(t) < 80 ? C.amber : C.green }} /></span>{pctText(rate(t))}</td><td>{t.grade ?? "—"}</td></tr>)}</tbody></table>
          )}
        </Card>
        <Card title="Guruhlar kesimida" note="Davomat va örtaça baho" wide>
          {groups.length === 0 ? <Empty /> : (
            <table className="an-table"><thead><tr><th>Guruh</th><th>Davomat</th><th>Baho</th><th>Yozuv</th></tr></thead>
              <tbody>{groups.map((g) => <tr key={g.label}><td>{g.label}</td><td><span className="an-meter"><u style={{ width: `${rate(g)}%`, background: rate(g) < 80 ? C.amber : C.green }} /></span>{pctText(rate(g))}</td><td>{g.grade ?? "—"}</td><td>{g.total}</td></tr>)}</tbody></table>
          )}
        </Card>
        <Card title="Xavf ostidagi öquvçilar" note="Eng köp dars qoldirganlar">
          {x.atRisk.length === 0 ? <Empty text="Dars qoldirganlar yöq." /> : <ul className="an-table-list is-3">{x.atRisk.map((r) => <li key={r.label + r.group}><span>{r.label}<small>{r.group}</small></span><b>{r.absent} / {r.total}</b><em className="is-bad">{pctText(share(r.absent, r.total))}</em></li>)}</ul>}
        </Card>
        <Card title="Guruhlar tölişi" note="Hozirgi holat"><ul className="an-table-list is-3">{data.groups.map((g) => <li key={g.label}><span>{g.label}</span><b>{g.filled} / {g.capacity}</b><em>{pctText(share(g.filled, g.capacity))}</em></li>)}</ul></Card>
      </div>
    </>
  );
}

function BooksTab({ data }: { data: Analytics }) {
  const b = data.books, x = data.extra.books;
  const active = b.byStatus.filter((r) => r.label !== "cancelled");
  const orders = active.reduce((s, r) => s + r.count, 0);
  const ordered = active.reduce((s, r) => s + r.total, 0);
  const paid = active.reduce((s, r) => s + r.paid, 0);
  const debt = b.debtByBranch.reduce((s, r) => s + r.amount, 0);
  return (
    <>
      <div className="an-kpis">
        <Kpi icon={<Banknote size={18} />} label="Kitob tölovlari" value={data.money.book} format={som} hint="Davr içida olingan pul" delta={<Delta now={data.money.book} prev={data.money.prev.book} />} tone="green" />
        <Kpi icon={<Package size={18} />} label="Buyurtmalar" value={orders} hint="Bekor qilinganlarsiz" />
        <Kpi icon={<Receipt size={18} />} label="Buyurtma summasi" value={ordered} format={som} hint={`Tölangan: ${pctText(ordered > 0 ? share(paid, ordered) : null)}`} />
        <Kpi icon={<AlertTriangle size={18} />} label="Filiallar qarzi" value={debt} format={som} hint="Barça vaqt · hozir" tone={debt > 0 ? "red" : "navy"} />
        <Kpi icon={<Clock size={18} />} label="Yetkaziş muddati" text={x.deliveryDays === null ? "—" : `${String(x.deliveryDays).replace(".", ",")} kun`} hint={`${x.delivered} ta yetkazilgan`} />
      </div>
      <div className="an-grid is-2-1">
        <Card title="Buyurtmalar dinamikasi" note={grainNote(data.range.grain)}>
          <AreaChart height={240} format={num} labels={x.ordersSeries.map((r) => bucketLabel(r.date, data.range.grain))} series={[{ name: "Buyurtmalar", color: C.navy, values: x.ordersSeries.map((r) => r.count), area: true }]} />
        </Card>
        <Card title="Tölov holati" note="Buyurtma summasidan">
          {ordered === 0 ? <Empty text="Bu davrda buyurtma yöq." /> : <Ring value={share(paid, ordered)} label="Tölangan" sub={<>{som(paid)} / {som(ordered)}</>} />}
        </Card>
      </div>
      <div className="an-grid">
        <Card title="Buyurtmalar holati" note="Şu davrda yaratilganlar" wide>
          {b.byStatus.length === 0 ? <Empty text="Bu davrda buyurtma yöq." /> : (
            <table className="an-table"><thead><tr><th>Holat</th><th>Soni</th><th>Summa</th><th>Tölangan</th></tr></thead>
              <tbody>{b.byStatus.map((r) => <tr key={r.label}><td>{BOOK_STATUS[r.label] ?? r.label}</td><td>{r.count}</td><td>{money(r.total)}</td><td>{money(r.paid)} <em>{pctText(r.total > 0 ? share(r.paid, r.total) : null)}</em></td></tr>)}</tbody></table>
          )}
        </Card>
        <Card title="Filiallar kesimida" note="Buyurtma, summa va tölangan uluş" wide>
          {x.byBranch.length === 0 ? <Empty /> : (
            <table className="an-table"><thead><tr><th>Filial</th><th>Buyurtma</th><th>Summa</th><th>Tölangan</th></tr></thead>
              <tbody>{x.byBranch.map((r) => { const p = r.total > 0 ? share(r.paid, r.total) : 0; return <tr key={r.label}><td>{r.label}</td><td>{r.count}</td><td>{money(r.total)}</td><td><span className="an-meter"><u style={{ width: `${p}%`, background: p < 60 ? C.amber : C.green }} /></span>{pctText(p)}</td></tr>; })}</tbody></table>
          )}
        </Card>
        <Card title="Eng köp buyurtma qilingan kitoblar" note="Dona böyiça"><Shares format={(v) => `${v} dona`} rows={b.top.map((r) => ({ label: r.label, value: r.count, extra: r.amount > 0 ? money(r.amount) : "narxi kiritilmagan" }))} /></Card>
        <Card title="Filiallar qarzi" note="Tölanmagan qoldiq"><Shares format={som} rows={b.debtByBranch.map((r) => ({ label: r.label, value: r.amount, extra: `${r.count} ta buyurtma` }))} empty="Qarz yöq." /></Card>
        <Card title="Kitob tuşumi: filiallar" note="Davr içida" wide><Shares format={som} rows={data.money.byBranch.map((r) => ({ label: r.label, value: r.amount, extra: `${r.count} ta tölov` }))} /></Card>
      </div>
    </>
  );
}
