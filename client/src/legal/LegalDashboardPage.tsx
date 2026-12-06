import { useMemo } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Award, Download, LayoutDashboard } from "lucide-react";
import { formatIsoDate } from "../services/dates";
import { Badge, daysAgoIso, downloadCsv, money, secondaryButton, todayIso } from "../admin/ui";
import { isModuleSubdomain } from "../services/subdomains";
import { useLegal } from "./useLegal";
import { useCollection } from "./useCollection";
import { getCollection, isPromiseOverdue, STAGES, type Stage } from "./collectionStore";

const monthLabel = (key: string) => {
  const [y, m] = key.split("-");
  return `${m}.${y}`;
};

/** Yuridik dashboard: ochiq ishlar, muddati o'tgan va'dalar, bosqichlar, oylik hisobot va bonus. */
export default function LegalDashboardPage() {
  const { cases } = useLegal();
  const { byCase } = useCollection();
  const base = isModuleSubdomain("yurist") ? "" : "/yurist";
  const today = todayIso();
  const week = daysAgoIso(-7);

  const data = useMemo(() => {
    const open = cases.filter((item) => item.status === "new" || item.status === "in_progress");
    const resolved = cases.filter((item) => item.status === "resolved");
    const stageCount = Object.fromEntries(STAGES.map((s) => [s.id, 0])) as Record<Stage, number>;
    const overdue: { caseId: string; name: string; date: string; amount: number }[] = [];
    const upcoming: typeof overdue = [];
    for (const item of open) {
      const col = byCase[item.id] ?? getCollection(item.id);
      stageCount[col.stage] += 1;
      for (const p of col.promises) {
        const row = { caseId: item.id, name: item.studentName, date: p.date, amount: p.amount };
        if (isPromiseOverdue(p)) overdue.push(row);
        else if (p.status === "pending" && p.date <= week) upcoming.push(row);
      }
    }
    overdue.sort((a, b) => a.date.localeCompare(b.date));
    upcoming.sort((a, b) => a.date.localeCompare(b.date));

    const months = new Map<string, { received: number; resolved: number; failed: number; recovered: number; bonus: number; bonusPaid: number }>();
    const slot = (key: string) => {
      if (!months.has(key)) months.set(key, { received: 0, resolved: 0, failed: 0, recovered: 0, bonus: 0, bonusPaid: 0 });
      return months.get(key)!;
    };
    for (const item of cases) slot(item.createdAt.slice(0, 7)).received += 1;
    for (const item of cases) {
      if (!item.resolvedAt) continue;
      const m = slot(item.resolvedAt.slice(0, 7));
      if (item.status === "resolved") {
        m.resolved += 1; m.recovered += item.recoveredAmount; m.bonus += item.bonus;
        if (item.bonusPaidAt) m.bonusPaid += item.bonus;
      } else if (item.status === "failed") m.failed += 1;
    }
    const report = [...months.entries()].sort((a, b) => b[0].localeCompare(a[0]));
    const closed = resolved.length + cases.filter((item) => item.status === "failed").length;
    return {
      open, stageCount, overdue, upcoming, report,
      openDebt: open.reduce((sum, item) => sum + item.amount, 0),
      recovered: resolved.reduce((sum, item) => sum + item.recoveredAmount, 0),
      bonusUnpaid: resolved.filter((item) => !item.bonusPaidAt).reduce((sum, item) => sum + item.bonus, 0),
      successRate: closed ? Math.round((resolved.length / closed) * 100) : null,
    };
  }, [cases, byCase, week]);

  const maxStage = Math.max(1, ...Object.values(data.stageCount));

  function exportReport() {
    downloadCsv(`yuridik-hisobot-${today}.csv`,
      ["Oy", "Kelgan", "Hal qilingan", "Hal bo‘lmagan", "Undirilgan", "Bonus", "To‘langan bonus"],
      data.report.map(([key, m]) => [monthLabel(key), m.received, m.resolved, m.failed, m.recovered, m.bonus, m.bonusPaid]));
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-bold text-gray-900"><LayoutDashboard size={22} /> Yuridik bo‘lim — umumiy ko‘rinish</h2>
        <p className="text-sm text-gray-500">Ochiq ishlar, va‘dalar, undirilgan summa va bonus hisobi.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card label="Ochiq ishlar" value={String(data.open.length)} />
        <Card label="Ochiq qarz" value={money(data.openDebt)} />
        <Card label="Undirilgan jami" value={money(data.recovered)} />
        <Card label="Muvaffaqiyat" value={data.successRate === null ? "—" : `${data.successRate}%`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-gray-200 bg-white p-5">
          <h3 className="mb-3 flex items-center gap-2 font-bold text-gray-900"><AlertTriangle size={18} className="text-red-600" /> Va‘dasi o‘tganlar ({data.overdue.length})</h3>
          {data.overdue.length === 0 ? <p className="text-sm text-gray-400">Muddati o‘tgan va‘da yo‘q.</p> : (
            <ul className="divide-y divide-gray-100 text-sm">
              {data.overdue.map((row, index) => (
                <li key={`${row.caseId}-${index}`} className="flex justify-between gap-2 py-2"><span className="font-semibold text-gray-900">{row.name}</span><span className="text-red-600">{formatIsoDate(row.date)} · {money(row.amount)}</span></li>
              ))}
            </ul>
          )}
        </section>
        <section className="rounded-2xl border border-gray-200 bg-white p-5">
          <h3 className="mb-3 font-bold text-gray-900">Yaqin 7 kundagi va‘dalar ({data.upcoming.length})</h3>
          {data.upcoming.length === 0 ? <p className="text-sm text-gray-400">Yaqin va‘da yo‘q.</p> : (
            <ul className="divide-y divide-gray-100 text-sm">
              {data.upcoming.map((row, index) => (
                <li key={`${row.caseId}-${index}`} className="flex justify-between gap-2 py-2"><span className="font-semibold text-gray-900">{row.name}</span><span className="text-gray-700">{formatIsoDate(row.date)} · {money(row.amount)}</span></li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-gray-200 bg-white p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-bold text-gray-900">Undirish bosqichlari (ochiq ishlar)</h3>
          <Link to={`${base}/debtors`} className="text-sm font-semibold text-green-700 hover:underline">Qarzdorlarga o‘tish</Link>
        </div>
        <div className="space-y-2">
          {STAGES.map((s) => (
            <div key={s.id} className="flex items-center gap-3 text-sm">
              <span className="w-40 text-gray-700">{s.label}</span>
              <div className="h-3 flex-1 rounded-full bg-gray-100"><div className="h-3 rounded-full bg-green-600" style={{ width: `${(data.stageCount[s.id] / maxStage) * 100}%` }} /></div>
              <strong className="w-8 text-right">{data.stageCount[s.id]}</strong>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <h3 className="flex items-center gap-2 font-bold text-gray-900"><Award size={18} /> Oylik hisobot <Badge className="bg-amber-50 text-amber-700">To‘lanmagan bonus: {money(data.bonusUnpaid)}</Badge></h3>
          <button type="button" className={secondaryButton} onClick={exportReport} disabled={data.report.length === 0}><Download size={16} /> CSV</button>
        </div>
        {data.report.length === 0 ? <p className="px-5 pb-5 text-sm text-gray-400">Hisobot uchun ma‘lumot yo‘q.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr><th className="px-5 py-3">Oy</th><th className="px-5 py-3 text-right">Kelgan</th><th className="px-5 py-3 text-right">Hal qilingan</th><th className="px-5 py-3 text-right">Hal bo‘lmagan</th><th className="px-5 py-3 text-right">Undirilgan</th><th className="px-5 py-3 text-right">Bonus</th><th className="px-5 py-3 text-right">To‘langan</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {data.report.map(([key, m]) => (
                  <tr key={key}><td className="px-5 py-3 font-semibold">{monthLabel(key)}</td><td className="px-5 py-3 text-right">{m.received}</td><td className="px-5 py-3 text-right">{m.resolved}</td><td className="px-5 py-3 text-right">{m.failed}</td><td className="px-5 py-3 text-right">{money(m.recovered)}</td><td className="px-5 py-3 text-right">{money(m.bonus)}</td><td className="px-5 py-3 text-right">{money(m.bonusPaid)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Card({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4">
      <span className="text-xs text-gray-500">{label}</span>
      <strong className="mt-1 block text-xl">{value}</strong>
    </div>
  );
}
