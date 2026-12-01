import { useCallback, useEffect, useState, type ReactNode } from "react";
import { BarChart3, Download, RefreshCw } from "lucide-react";
import { getReportOverview, type ReportOverview } from "../services/academicApi";
import { ErrorNote } from "./studentUi";
import { daysAgoIso, downloadCsv, money, secondaryButton, todayIso } from "./ui";

const STUDENT_STATUS: Record<string, string> = {
  waiting: "Imtihon kutmoqda",
  testing: "Testda",
  tested: "Test topshirgan",
  grouped: "Guruhda",
};
const ORDER_STATUS: Record<string, string> = {
  new: "Yangi",
  accepted: "Qabul qilindi",
  printing: "Bosilmoqda",
  ready: "Tayyor",
  delivered: "Yetkazildi",
  cancelled: "Bekor qilindi",
};
const APPLICATION_STATUS: Record<string, string> = {
  new: "Yangi",
  contacted: "Bog‘lanildi",
  accepted: "Qabul qilindi",
  rejected: "Rad etildi",
};

const PRESETS = [
  { label: "7 kun", days: 7 },
  { label: "30 kun", days: 30 },
  { label: "90 kun", days: 90 },
  { label: "1 yil", days: 365 },
];

export default function ReportsPage() {
  const [from, setFrom] = useState(daysAgoIso(30));
  const [to, setTo] = useState(todayIso());
  const [data, setData] = useState<ReportOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await getReportOverview(from, to));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Hisobotni yuklab bo‘lmadi.");
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    void load();
  }, [load]);

  function exportCsv() {
    if (!data) return;
    const rows: (string | number)[][] = [
      ["Davr", `${data.range.from} — ${data.range.to}`, ""],
      ["O‘quvchilar", "Ro‘yxatdan o‘tgan", data.students.registered],
      ...data.students.byStatus.map((s): (string | number)[] => ["O‘quvchilar (hozirgi holat)", STUDENT_STATUS[s.status] ?? s.status, s.count]),
      ...data.students.bySource.map((s): (string | number)[] => ["Manba", s.source, s.count]),
      ...data.exams.map((e): (string | number)[] => ["Imtihon", `${e.subject} — ${e.level}-daraja`, `${e.count} ta, o‘rtacha ${e.avgPercent ?? "—"}%`]),
      ["Guruhlar", "Faol guruhlar", data.groups.groups],
      ["Guruhlar", "Jami o‘rin / band", `${data.groups.seats} / ${data.groups.filled}`],
      ...data.books.map((b): (string | number)[] => ["Kitob buyurtmalari", ORDER_STATUS[b.status] ?? b.status, `${b.count} ta, ${b.total} so‘m, to‘langan ${b.paid}`]),
      ...data.applications.map((a): (string | number)[] => ["Arizalar", APPLICATION_STATUS[a.status] ?? a.status, a.count]),
      ["Moliya", "Tushum", data.finance.income],
      ["Moliya", "Xarajat", data.finance.expenses],
      ["Moliya", "Kitob buyurtmalari", data.finance.bookSpend],
      ["Moliya", "Qoldiq", data.finance.balance],
    ];
    downloadCsv(`hisobot-${data.range.from}_${data.range.to}.csv`, ["Bo‘lim", "Ko‘rsatkich", "Qiymat"], rows);
  }

  const occupancy = data && data.groups.seats > 0 ? Math.round((data.groups.filled / data.groups.seats) * 100) : 0;

  return (
    <div className="admin-page">
      <div className="admin-page-title">
        <span className="admin-page-icon"><BarChart3 size={24} /></span>
        <div>
          <h2>Hisobotlar</h2>
          <p>Tanlangan davr bo‘yicha qabul, imtihon, guruhlar, kitoblar va moliya ko‘rsatkichlari.</p>
        </div>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={() => void load()} className={secondaryButton}><RefreshCw size={16} /> Yangilash</button>
          <button type="button" onClick={exportCsv} disabled={!data} className={secondaryButton}><Download size={16} /> CSV</button>
        </div>
      </div>

      <ErrorNote message={error} />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {PRESETS.map((preset) => (
          <button key={preset.days} type="button" onClick={() => { setFrom(daysAgoIso(preset.days)); setTo(todayIso()); }} className="rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-green-50">{preset.label}</button>
        ))}
        <div className="ml-auto flex items-center gap-2 text-sm text-gray-600">
          <input aria-label="Boshlanish sanasi" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm" />
          <span>—</span>
          <input aria-label="Tugash sanasi" type="date" value={to} min={from} max={todayIso()} onChange={(e) => setTo(e.target.value)} className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm" />
        </div>
      </div>

      {loading && !data ? (
        <p className="p-8 text-center text-sm text-gray-500">Yuklanmoqda…</p>
      ) : data ? (
        <div className={`space-y-5 ${loading ? "opacity-60" : ""}`}>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Yangi o‘quvchilar" value={String(data.students.registered)} />
            <Stat label="Tushum" value={money(data.finance.income)} />
            <Stat label="Xarajat (kitoblar bilan)" value={money(data.finance.expenses + data.finance.bookSpend)} />
            <Stat label="Qoldiq" value={money(data.finance.balance)} tone={data.finance.balance < 0 ? "bad" : "good"} />
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Section title="O‘quvchilar holati (hozir)">
              <Rows rows={data.students.byStatus.map((s) => [STUDENT_STATUS[s.status] ?? s.status, s.count])} empty="O‘quvchilar yo‘q." />
            </Section>
            <Section title="Qayerdan eshitgan (davr ichida)">
              <Rows rows={data.students.bySource.map((s) => [s.source, s.count])} empty="Bu davrda ro‘yxatdan o‘tish bo‘lmagan." />
            </Section>
            <Section title="Imtihon natijalari (davr ichida)">
              <Rows rows={data.exams.map((e) => [`${e.subject} · ${e.level}-daraja`, `${e.count} ta${e.avgPercent !== null ? ` · o‘rtacha ${e.avgPercent}%` : ""}`])} empty="Bu davrda test topshirilmagan." />
            </Section>
            <Section title="Guruhlar">
              <Rows rows={[["Faol guruhlar", data.groups.groups], ["O‘rinlar (band / jami)", `${data.groups.filled} / ${data.groups.seats}`], ["To‘ldirilganlik", `${occupancy}%`]]} empty="" />
            </Section>
            <Section title="Kitob buyurtmalari (davr ichida)">
              <Rows rows={data.books.map((b) => [ORDER_STATUS[b.status] ?? b.status, `${b.count} ta · ${money(b.total)}`])} empty="Bu davrda buyurtma berilmagan." />
            </Section>
            <Section title="Saytdan arizalar (davr ichida)">
              <Rows rows={data.applications.map((a) => [APPLICATION_STATUS[a.status] ?? a.status, a.count])} empty="Bu davrda ariza kelmagan." />
            </Section>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5">
      <p className="text-sm text-gray-500">{label}</p>
      <strong className={`mt-2 block text-2xl ${tone === "bad" ? "text-red-600" : tone === "good" ? "text-green-700" : "text-gray-900"}`}>{value}</strong>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5">
      <h3 className="mb-3 text-sm font-bold text-gray-900">{title}</h3>
      {children}
    </section>
  );
}

function Rows({ rows, empty }: { rows: (string | number)[][]; empty: string }) {
  if (rows.length === 0) return <p className="text-sm text-gray-500">{empty}</p>;
  return (
    <dl className="divide-y divide-gray-100 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4 py-2.5">
          <dt className="text-gray-600">{label}</dt>
          <dd className="text-right font-semibold text-gray-900">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
