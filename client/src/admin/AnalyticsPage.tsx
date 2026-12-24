import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { usePaymentMethods } from "../lib/paymentMethods";
import { ArrowDownRight, ArrowUpRight, Download, GraduationCap, Minus, RefreshCw, Banknote, TrendingUp, Percent, AlertTriangle } from "lucide-react";
import { getAnalytics, type Analytics } from "../services/academicApi";
import { downloadCsv } from "./ui";
import { AreaChart, Columns, Donut, Funnel, Num, Ring, Shares } from "./analytics-charts";
import { BooksSection, ExpensesSection } from "./AnalyticsBooksExpenses";
import { compact, pctText, share } from "./analytics-utils";
import "./analytics.css";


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
const dayLabel = (value: string) => `${Number(value.slice(8, 10))} ${MONTHS[Number(value.slice(5, 7)) - 1]}`;
const fullDate = (value: string) => `${value.slice(8, 10)}.${value.slice(5, 7)}.${value.slice(0, 4)}`;
const monthLabel = (value: string) => `${MONTHS[Number(value.slice(5, 7)) - 1]} ${value.slice(2, 4)}`;
const bucketLabel = (value: string, grain: Analytics["range"]["grain"]) => (grain === "month" ? monthLabel(value) : dayLabel(value));
const som = (value: number) => `${compact(value)} söm`;
const num = (value: number) => String(Math.round(value));
const ta = (value: number) => `${Math.round(value)} ta`;

const C = { navy: "#0f1b33", green: "#1f9d6a", gray: "#b9c3d6", amber: "#d9a441", red: "#c8553d", blue: "#4a78c2", teal: "#2a9d8f" };

function Delta({ now, prev, unit = "%", invert = false }: { now: number | null; prev: number | null; unit?: "%" | "pp"; invert?: boolean }) {
  if (now === null || prev === null || (unit === "%" && prev === 0)) return null;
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

type ProfitView = { income: number; prevIncome: number; spend: number; prevSpend: number; profit: number; prevProfit: number };

/** Sof foyda hisobi: qayerdan pul tushdi va qayerga ketdi, har qator oldingi davr bilan va tushumdagi ulushi bilan. */
function ProfitCard({ m, view, multi }: { m: Analytics["money"]; view: ProfitView; multi: boolean }) {
  const p = m.prev;
  const rows: { label: string; now: number; prev: number; note?: string }[] = [
    { label: "Xarajatlar", now: m.expenses, prev: p.expenses, note: "ijara, kommunal va boşqa çiqimlar" },
    { label: "Kitob tannarxi", now: m.bookCost, prev: p.bookCost, note: multi ? "nashriyotdan olingan kitoblar (sotilmagani ham)" : "markaziy: barça filiallarda körinadi" },
    { label: "O‘qituvçilar oyligi", now: m.teacherPay, prev: p.teacherPay, note: "kelgan dars × kurs narxi ÷ 12,5 × foiz" },
    { label: "Support oyligi", now: m.supportPay, prev: p.supportPay, note: "ötilgan qoldirilgan darslar" },
    { label: "Xodimlar oyligi", now: m.payroll, prev: p.payroll, note: "HR oylik hisobi (hisoblanmagan oyda kartadagi oylik)" },
    { label: "KPI", now: m.kpi, prev: p.kpi, note: "yozilgan mukofotlar" },
  ];
  const ofIncome = (value: number) => (view.income > 0 ? pctText(share(value, view.income)) : "—");
  return (
    <Card title="Sof foyda hisobi" note="Tuşum − barça çiqimlar. Har qator oldingi teng davr bilan" wide>
      <div className="an-scroll">
        <table className="an-table an-profit">
          <thead><tr><th>Modda</th><th>Şu davr</th><th>Oldingi davr</th><th>Tuşumdan</th></tr></thead>
          <tbody>
            <tr className="is-group"><td>Kurs tölovlari</td><td>{som(m.course)}</td><td>{som(p.course)}</td><td>{ofIncome(m.course)}</td></tr>
            <tr className="is-group"><td>Kitob sotuvi</td><td>{som(m.book)}</td><td>{som(p.book)}</td><td>{ofIncome(m.book)}</td></tr>
            <tr className="is-total"><td>Jami tuşum</td><td>{som(view.income)}</td><td>{som(view.prevIncome)}</td><td>100%</td></tr>
            {rows.map((row) => (
              <tr key={row.label}>
                <td>− {row.label}{row.note && <small> · {row.note}</small>}</td>
                <td className={row.now > 0 ? "an-neg" : ""}>{som(row.now)}</td>
                <td>{som(row.prev)}</td>
                <td>{ofIncome(row.now)}</td>
              </tr>
            ))}
            <tr className="is-total"><td>Jami çiqim</td><td className="an-neg">{som(view.spend)}</td><td>{som(view.prevSpend)}</td><td>{ofIncome(view.spend)}</td></tr>
            <tr className="is-result"><td>Sof foyda</td><td className={view.profit < 0 ? "an-neg" : "an-pos"}>{som(view.profit)}</td><td>{som(view.prevProfit)}</td><td>{ofIncome(view.profit)}</td></tr>
          </tbody>
        </table>
      </div>
    </Card>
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
    // Odamlarga: xodimlar oyligi + KPI + o'qituvchilar va support oyligi. Sof foyda kitob tannarxini ham ayiradi.
    const staff = m.payroll + m.kpi + m.teacherPay + m.supportPay;
    const prevStaff = m.prev.payroll + m.prev.kpi + m.prev.teacherPay + m.prev.supportPay;
    const spend = m.expenses + m.bookCost + staff;
    const prevSpend = m.prev.expenses + m.prev.bookCost + prevStaff;
    return { income, prevIncome, staff, prevStaff, spend, prevSpend, profit: income - spend, prevProfit: prevIncome - prevSpend };
  }, [data]);

  // Bir nechta filial ko'rinib turganda (Barcha filiallar) filiallar solishtiruvi va kitob bo'limi bor.
  // Bitta filial tanlanganda kitob to'lovlari/buyurtmalari markaziy hisoblanadi va filial kesimida bo'sh bo'ladi.
  const multi = !data || (data.filials?.length ?? 0) > 1;

  function exportCsv() {
    if (!data || !view) return;
    const name = `analitika-${data.range.from}_${data.range.to}.csv`;
    const m = data.money, x = data.extra;
    const sharesOf = (title: string, rows: { label: string; v: number }[]) => { const t = rows.reduce((s, r) => s + r.v, 0); return rows.map((r) => [title, r.label, r.v, share(r.v, t)]); };
    const c = x.money.collection, c2 = x.students.cohort;
    downloadCsv(name, ["Bölim", "Nomi", "Qiymat", "Oldingi davr / Uluş %"], [
      ["Körsatkiç", "Jami tuşum", view.income, view.prevIncome],
      ["Körsatkiç", "Çiqim (xarajat + kitob + oyliklar + KPI)", view.spend, view.prevSpend],
      ["Körsatkiç", "Sof natija", view.profit, view.prevProfit],
      ["Körsatkiç", "Öquvçilar soni (guruhda)", data.students.byStatus.find((r) => r.label === "grouped")?.count ?? 0, ""],
      ["Körsatkiç", "Qarzdorlik", data.debt.total, ""],
      ["Reja (şu oy)", "Kutilgan tölov", c.expected, ""], ["Reja (şu oy)", "Undirilgan", c.collected, share(c.collected, c.expected)],
      ["Tuşum tarkibi", "Kurs tölovlari", m.course, share(m.course, view.income)], ["Tuşum tarkibi", "Kitob tölovlari", m.book, share(m.book, view.income)],
      ["Çiqim tarkibi", "Xarajat", m.expenses, ""], ["Çiqim tarkibi", "Kitob tannarxi", m.bookCost, ""], ["Çiqim tarkibi", "O‘qituvçilar oyligi", m.teacherPay, ""], ["Çiqim tarkibi", "Support oyligi", m.supportPay, ""], ["Çiqim tarkibi", "Xodimlar oyligi", m.payroll, ""], ["Çiqim tarkibi", "KPI", m.kpi, ""],
      ...sharesOf("Kurs: fanlar", m.bySubject.map((r) => ({ label: r.label, v: r.amount }))),
      ...sharesOf("Kurs: tölov usuli", m.byMethod.map((r) => ({ label: methodLabel(r.method), v: r.amount }))),
      ...sharesOf("Xarajat: kategoriya", m.byCategory.map((r) => ({ label: r.label, v: r.amount }))),
      ["Voronka", "Röyxatdan ötgan", c2.registered, ""], ["Voronka", "Test topşirgan", c2.tested, ""], ["Voronka", "Guruhga biriktirilgan", c2.grouped, ""],
      ...x.students.sourceConv.map((r) => ["Manba", r.label, `${r.count} ta kelgan / ${r.grouped} ta guruhda`, share(r.grouped, r.count)]),
      ...x.students.bySubject.map((r) => ["Qiziqqan fan", r.label, r.count, ""]),
      ...(data.filials ?? []).map((f) => ["Filial: " + f.name, "Tuşum / Xarajat / Yangi öquvçi / Qarz", `${f.income} / ${f.expenses} / ${f.students} / ${f.debt}`, ""]),
      ...x.money.history.map((r) => ["12 oy: " + r.month, "Kurs / Kitob / Xarajat / Xodimlar", `${r.course} / ${r.book} / ${r.expenses} / ${r.payroll + r.kpi}`, ""]),
      ...m.series.map((r) => ["Dinamika " + r.date, "Kurs / Kitob / Xarajat / Xodimlar", `${r.course} / ${r.book} / ${r.expenses} / ${r.payroll + r.kpi}`, ""]),
    ]);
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
        <div key={`${data.range.from}|${data.range.to}`} className={`an-body${loading ? " is-loading" : ""}`}>
          <OverviewTab data={data} view={view} multi={multi} />
          <BooksSection from={data.range.from} to={data.range.to} />
          <ExpensesSection from={data.range.from} to={data.range.to} />
        </div>
      )}
    </div>
  );
}

type View = { income: number; prevIncome: number; staff: number; prevStaff: number; spend: number; prevSpend: number; profit: number; prevProfit: number };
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
  const m = data.money, ms = moneySeries(data), x = data.extra;
  const cohort = x.students.cohort;
  const coll = x.money.collection;
  const { label: methodLabel } = usePaymentMethods();
  const debtTotal = x.money.debtBuckets.reduce((sum, r) => sum + r.amount, 0);
  const collPct = coll.expected > 0 ? Math.min(100, Math.round((coll.collected / coll.expected) * 1000) / 10) : 0;
  const activeStudents = data.students.byStatus.find((r) => r.label === "grouped")?.count ?? 0;
  return (
    <>
      <div className="an-kpis">
        <Kpi icon={<Banknote size={18} />} label="Jami tuşum" value={view.income} format={som} hint={`${m.payments} ta kurs tölovi`} delta={<Delta now={view.income} prev={view.prevIncome} />} tone="green" />
        <Kpi icon={<TrendingUp size={18} />} label="Sof natija" value={view.profit} format={profitText} hint={`çiqim ${compact(view.spend)} · pastda tarkibi`} delta={<Delta now={view.profit} prev={view.prevProfit} />} tone={view.profit < 0 ? "red" : "green"} />
        <Kpi icon={<GraduationCap size={18} />} label="Öquvçilar soni" value={activeStudents} hint="guruhda öqiydi · hozir" />
        <Kpi icon={<Percent size={18} />} label="Tölangan pul" text={coll.expected > 0 ? pctText(collPct) : "—"} hint={coll.expected > 0 ? `şu oy: ${compact(coll.collected)} / ${compact(coll.expected)}` : "reja yöq"} tone={coll.expected > 0 && collPct < 50 ? "amber" : "green"} />
        <Kpi icon={<AlertTriangle size={18} />} label="Qarzdorlik" value={data.debt.total} format={som} hint={`${data.debt.debtors} ta öquvçi`} tone={data.debt.total > 0 ? "red" : "navy"} />
      </div>
      <ProfitCard m={m} view={view} multi={multi} />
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
      <Card title="Oxirgi 12 oy" note="Oylik tuşum va çiqim (xarajat + xodimlar)" wide right={<Legend items={[["Tuşum", C.navy], ["Çiqim", C.amber]]} />}>
        <Columns height={220} every={2} items={x.money.history.map((r) => ({ label: monthLabel(r.month), parts: [{ key: "i", name: "Tuşum", value: r.course + r.book, color: C.navy }, { key: "o", name: "Çiqim", value: r.expenses + r.payroll + r.kpi, color: C.amber }] }))} />
      </Card>
      <div className="an-grid">
        <Card title="Qarzdorlik tarkibi" note={`Jami ${som(debtTotal)} · qarz summasi böyiça`}><Shares rows={x.money.debtBuckets.map((r) => ({ label: r.label, value: r.amount, extra: `${r.count} ta` }))} empty="Qarzdorlik yöq." format={som} /></Card>
        <Card title="Tölov usullari" note="Pul qaysi yöl bilan keldi"><Shares format={som} rows={m.byMethod.map((r) => ({ label: methodLabel(r.method), value: r.amount, extra: `${r.count} ta` }))} empty="Bu davrda tölov yöq." /></Card>
        <Card title="Kurs: fanlar böyiça" note="Qaysi fandan qança tuşum"><Shares format={som} rows={m.bySubject.map((r) => ({ label: r.label, value: r.amount, extra: `${r.count} ta` }))} empty="Bu davrda tölov yöq." /></Card>
        <Card title="Xarajatlar: kategoriya" note={`Jami ${som(m.expenses)} · summa böyiça`}><Shares format={som} rows={m.byCategory.map((r) => ({ label: r.label, value: r.amount, extra: `${r.count} ta` }))} empty="Bu davrda xarajat yöq." /></Card>
      </div>
      <div className="an-grid">
        <Card title="Qabul voronkasi" note="Röyxatdan ötgan → imtihon → guruh">
          <Funnel steps={[{ label: "Röyxatdan ötgan", value: cohort.registered, color: C.navy }, { label: "Test topşirgan", value: cohort.tested, color: C.blue }, { label: "Guruhga biriktirilgan", value: cohort.grouped, color: C.green }]} />
        </Card>
        <Card title="Reja bajarilişi" note="Şu oy: kurs + kitob, kutilgan va undirilgani">
          {coll.expected === 0 ? <Empty text="Kutilgan tölov yöq." /> : <Ring value={collPct} label="Yiğilgan" sub={<>{som(coll.collected)} / {som(coll.expected)}</>} color={collPct < 50 ? C.amber : C.green} />}
        </Card>
      </div>
      <div className="an-grid">
        <Card title="Manbalar samaradorligi" note="Neçta kelgan va guruhga ötgan">
          {x.students.sourceConv.length === 0 ? <Empty /> : <ul className="an-table-list is-3">{x.students.sourceConv.map((r) => <li key={r.label}><span>{r.label}</span><b>{r.count} ta</b><em>{pctText(share(r.grouped, r.count))} guruhda</em></li>)}</ul>}
        </Card>
        <Card title="Qiziqqan fanlar" note="Qaysi fanga talab köp"><Shares format={ta} rows={countRows(x.students.bySubject)} /></Card>
      </div>
    </>
  );
}

