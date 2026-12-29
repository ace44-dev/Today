import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChartColumn, Search } from "lucide-react";
import { getExamRating, levelLabel, listExamResults, listExamSubjects, listTestResults, type ExamRatingRow, type ExamResults, type ExamSubjectChoice, type TestResult } from "../services/hrApi";
import { ErrorNote } from "./studentUi";
import { Badge, PageHeader, inputClass } from "./ui";

const fmt = (iso: string) => { const d = new Date(iso); return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`; };

/** Natijalar: ikki tab, Fan imtihonlari va Testlar (bölim testlari). Mashq natijalari körinmaydi. */
export default function HrResultsPage() {
  const [view, setView] = useState<"exams" | "rating" | "tests">("exams");
  return (
    <div className="space-y-5">
      <PageHeader icon={<ChartColumn size={20} />} title="Natijalar" description="Xodimlar topşirgan imtihon va testlar natijalari. Mashq natijalari bu yerda körinmaydi." />
      <div className="inline-flex gap-1 rounded-2xl border border-gray-200 bg-white p-1" role="tablist">
        {([["exams", "Fan imtihonlari"], ["rating", "Reyting"], ["tests", "Sinov va yo‘riqnoma"]] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setView(id)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${view === id ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-100"}`}>{label}</button>
        ))}
      </div>
      {view === "exams" ? <ExamResultsView /> : view === "rating" ? <RatingView /> : <TestResultsView />}
    </div>
  );
}

/** Reyting: rasmiy imtihonlar o'rtacha foizi bo'yicha (kirmagan imtihon 0 %). */
function RatingView() {
  const [rows, setRows] = useState<ExamRatingRow[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { getExamRating().then((r) => setRows(r.items)).catch((err: Error) => setError(err.message)); }, []);
  if (error) return <ErrorNote message={error} />;
  if (rows && rows.length === 0) return <p className="rounded-2xl border border-dashed border-gray-200 bg-white px-4 py-12 text-center text-sm text-gray-500">Reyting uçun hali baholangan imtihon yöq.</p>;
  return (
    <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
      <p className="border-b border-gray-100 px-4 py-3 text-sm text-gray-600">Xodimning barça rasmiy fan imtihonlari örtaça foizi. Vaqtida kirmagan imtihon 0 % deb hisoblanadi. Mashqlar hisobga olinmaydi.</p>
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="bg-gray-50 text-xs text-gray-500"><tr>
          <th className="px-4 py-3 font-semibold">Örni</th><th className="px-4 py-3 font-semibold">Xodim</th><th className="px-4 py-3 font-semibold">Filial</th>
          <th className="px-4 py-3 text-right font-semibold">Imtihonlar</th><th className="px-4 py-3 text-right font-semibold">Kirmagan</th><th className="px-4 py-3 text-right font-semibold">Örtaça</th>
        </tr></thead>
        <tbody className="divide-y divide-gray-100">
          {(rows ?? []).map((r) => (
            <tr key={r.employeeId}>
              <td className="px-4 py-3 font-semibold tabular-nums text-gray-900">{r.rank}</td>
              <td className="px-4 py-3"><span className="font-semibold text-gray-900">{r.name}</span>{r.positionName && <span className="block text-xs text-gray-500">{r.positionName}</span>}</td>
              <td className="px-4 py-3 text-gray-600">{r.filialName ?? "—"}</td>
              <td className="px-4 py-3 text-right tabular-nums">{r.exams}</td>
              <td className="px-4 py-3 text-right tabular-nums">{r.missed ? <span className="text-red-600">{r.missed}</span> : "0"}</td>
              <td className="px-4 py-3 text-right"><Badge className={r.average >= 70 ? "bg-green-50 text-green-700" : r.average >= 50 ? "bg-amber-50 text-amber-700" : "bg-red-50 text-red-700"}>{r.average} %</Badge></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TestResultsView() {
  const [results, setResults] = useState<TestResult[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { listTestResults().then(setResults).catch((err: Error) => setError(err.message)); }, []);
  if (error) return <ErrorNote message={error} />;
  if (results && results.length === 0) return <p className="rounded-2xl border border-dashed border-gray-200 bg-white px-4 py-12 text-center text-sm text-gray-500">Hali topşirilgan test yöq.</p>;
  return (
    <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead className="border-b border-gray-100 text-xs text-gray-500"><tr>
          <th className="px-4 py-3 font-semibold">Xodim</th><th className="px-3 py-3 font-semibold">Test</th><th className="px-3 py-3 font-semibold">Tür</th>
          <th className="px-3 py-3 text-right font-semibold">Natija</th><th className="px-3 py-3 font-semibold">Daraja</th><th className="px-3 py-3 font-semibold">Sana</th>
        </tr></thead>
        <tbody>
          {(results ?? []).map((r) => (
            <tr key={r.id} className="border-b border-gray-50 last:border-0">
              <td className="px-4 py-3"><span className="block font-semibold text-gray-900">{r.employeeName}</span><span className="block text-xs text-gray-500">{r.departmentName}</span></td>
              <td className="px-3 py-3 text-gray-700">{r.paperTitle ?? "—"}</td>
              <td className="px-3 py-3 text-gray-700">{r.kind === "probation" ? "Sinov testi" : r.kind === "guide" ? "Yo‘riqnoma imtihoni" : r.kind === "assigned" ? "Tayinlangan" : "Davriy"}</td>
              <td className="px-3 py-3 text-right tabular-nums"><Badge className={r.passed ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}>{r.percent}% · {r.correct}/{r.total}</Badge></td>
              <td className="px-3 py-3 text-gray-700">{r.level ? levelLabel(r.level) : "—"}</td>
              <td className="px-3 py-3 text-gray-500">{r.finishedAt.slice(0, 10)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ExamResultsView() {
  const [subjects, setSubjects] = useState<ExamSubjectChoice[]>([]);
  const [subject, setSubject] = useState("");
  const [search, setSearch] = useState("");
  const [data, setData] = useState<ExamResults | null>(null);
  const [error, setError] = useState("");

  useEffect(() => { void listExamSubjects().then(setSubjects).catch(() => setSubjects([])); }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => { listExamResults(subject, search).then((r) => { setData(r); setError(""); }).catch((err: Error) => setError(err.message)); }, 250);
    return () => window.clearTimeout(timer);
  }, [subject, search]);

  const summary = data?.summary;
  const cards: Array<{ label: string; value: string }> = [
    { label: "Topşirilgan", value: String(summary?.total ?? 0) },
    { label: "Baholangan", value: String(summary?.graded ?? 0) },
    { label: "Baholanmoqda", value: String(summary?.pending ?? 0) },
    { label: "O‘rtaça natija", value: summary?.averagePercent != null ? `${summary.averagePercent} %` : "—" },
  ];

  return (
    <div className="space-y-5">
      <ErrorNote message={error} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {cards.map((card) => (
          <div key={card.label} className="rounded-2xl border border-gray-200 bg-white px-4 py-3">
            <p className="text-xs text-gray-500">{card.label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-gray-900">{card.value}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input className={`${inputClass} pl-9`} placeholder="Xodim ismi bo‘yiça qidiriş" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Xodimni qidirish" />
        </div>
        <select className={`${inputClass} sm:max-w-xs`} value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Fan">
          <option value="">Hamma fanlar</option>
          {subjects.map((s) => <option key={s.subject} value={s.subject}>{s.subject}</option>)}
        </select>
      </div>
      {data && data.items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-gray-200 bg-white px-4 py-12 text-center text-sm text-gray-500">Hali topşirilgan imtihon yöq.</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-gray-100 text-xs text-gray-500">
              <tr><th className="px-4 py-3 font-semibold">Xodim</th><th className="px-4 py-3 font-semibold">Fan va varaq</th><th className="px-4 py-3 font-semibold">Ball</th><th className="px-4 py-3 font-semibold">Daraja</th><th className="px-4 py-3 font-semibold">Holat</th><th className="px-4 py-3 font-semibold">Sana</th></tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {(data?.items ?? []).map((r) => {
                const percent = r.maxScore && r.maxScore > 0 ? Math.round(((r.score ?? 0) / r.maxScore) * 100) : null;
                return (
                  <tr key={r.id}>
                    <td className="px-4 py-3"><Link to={`../employees/${r.employeeId}`} className="font-semibold text-gray-900 hover:underline">{r.employeeName}</Link>
                      {r.filialName && <span className="block text-xs text-gray-500">{r.filialName}</span>}</td>
                    <td className="px-4 py-3"><span className="block text-gray-900">{r.subject}</span><span className="block text-xs text-gray-500">{r.title}</span></td>
                    <td className="px-4 py-3 tabular-nums">{r.score ?? 0} / {r.maxScore ?? 0}{percent !== null && <span className="ml-2 text-gray-500">{percent} %</span>}</td>
                    <td className="px-4 py-3">{r.level ? <span title={`${r.level.scale}: ${r.level.points}`} className="whitespace-nowrap rounded-full bg-green-50 px-3 py-1.5 text-xs font-semibold text-green-700">{r.level.level}</span> : <span className="text-gray-400">—</span>}</td>
                    <td className="px-4 py-3">{r.needsGrading ? <Badge className="bg-blue-50 text-blue-700">Baholanmoqda</Badge> : <Badge className="bg-green-50 text-green-700">Yakunlangan</Badge>}</td>
                    <td className="px-4 py-3 tabular-nums text-gray-600">{fmt(r.submittedAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
