import { useCallback, useEffect, useMemo, useState } from "react";
import { Search, Send, X } from "lucide-react";
import {
  assignTest, cancelTestAssignment, listAssignableEmployees, listTestAssignments, listTestPapers,
  type AssignableEmployee, type TestAssignment, type TestPaper,
} from "../services/hrApi";
import { ErrorNote } from "./studentUi";
import HrExamAssign from "./HrExamAssign";
import { Badge, inputClass, primaryButton, secondaryButton } from "./ui";

const stateOf = (a: TestAssignment) => {
  if (a.status === "pending") return { label: "Kutilmoqda", cls: "bg-amber-50 text-amber-700" };
  if (a.testStatus === "done") return { label: a.passed ? `O‘tdi · ${a.percent}%` : `O‘tmadi · ${a.percent}%`, cls: a.passed ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700" };
  if (a.testStatus === "grading") return { label: "Baholanmoqda", cls: "bg-blue-50 text-blue-700" };
  return { label: "Topşirmoqda", cls: "bg-blue-50 text-blue-700" };
};

/** Imtihon boşlaş: aniq varaqni bir yoki bir nechta xodimga tayinlaydi; xodim Telegram Mini App'da topşiradi. */
export default function HrAssign({ onChanged }: { onChanged?: () => void }) {
  const [mode, setMode] = useState<"test" | "exam">("test");
  const [papers, setPapers] = useState<TestPaper[]>([]);
  const [employees, setEmployees] = useState<AssignableEmployee[]>([]);
  const [assignments, setAssignments] = useState<TestAssignment[]>([]);
  const [paperId, setPaperId] = useState<number | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const loadAssignments = useCallback(() => listTestAssignments().then(setAssignments).catch((err: Error) => setError(err.message)), []);
  useEffect(() => {
    void listTestPapers({ status: "published" }).then(setPapers).catch((err: Error) => setError(err.message));
    void loadAssignments();
  }, [loadAssignments]);
  useEffect(() => {
    const timer = window.setTimeout(() => { listAssignableEmployees(search).then(setEmployees).catch((err: Error) => setError(err.message)); }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const paper = papers.find((p) => p.id === paperId) ?? null;
  const shown = useMemo(() => (paper ? employees.filter((e) => e.departmentId === paper.departmentId) : employees), [employees, paper]);
  const toggle = (id: number) => setPicked((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  const submit = async () => {
    if (!paperId || picked.size === 0) return;
    setBusy(true); setError(""); setNote("");
    try {
      const r = await assignTest(paperId, [...picked]);
      setNote(`${r.created} ta xodimga tayinlandi${r.skipped ? `, ${r.skipped} tasida kutilayotgan imtihon bor` : ""}.`);
      setPicked(new Set()); await loadAssignments(); onChanged?.();
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };
  const cancel = async (id: number) => {
    try { await cancelTestAssignment(id); await loadAssignments(); } catch (err) { setError((err as Error).message); }
  };

  const switcher = (
    <div className="mb-4 inline-flex rounded-xl bg-white p-1" role="tablist" aria-label="Imtihon turi">
      {([["test", "Test varag‘i"], ["exam", "Fan imtihoni"]] as const).map(([key, label]) => (
        <button key={key} type="button" role="tab" aria-selected={mode === key} onClick={() => setMode(key)}
          className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold ${mode === key ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-50"}`}>{label}</button>
      ))}
    </div>
  );
  if (mode === "exam") return <div>{switcher}<HrExamAssign onChanged={onChanged} /></div>;

  return (
    <div>
    {switcher}
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="rounded-2xl border border-gray-200 bg-white p-4">
        <h2 className="mb-3 text-base font-semibold text-gray-900">Imtihon boşlaş</h2>
        <ErrorNote message={error} />
        {note && <p className="mb-3 rounded-xl bg-green-50 px-3 py-2 text-sm text-green-700">{note}</p>}
        <label className="mb-1 block text-sm font-semibold text-gray-700" htmlFor="assign-paper">Test varag‘i</label>
        <select id="assign-paper" className={`${inputClass} mb-4`} value={paperId ?? ""} onChange={(e) => { setPaperId(e.target.value ? Number(e.target.value) : null); setPicked(new Set()); }}>
          <option value="">Nashr qilingan varaqni tanlang</option>
          {papers.map((p) => <option key={p.id} value={p.id}>{p.departmentName} · {p.title}</option>)}
        </select>
        <div className="relative mb-3">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input className={`${inputClass} pl-9`} placeholder="Xodim ismi bo‘yicha qidirish" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Xodimni qidirish" />
        </div>
        {paper && <p className="mb-2 text-xs text-gray-500">Faqat «{paper.departmentName}» bölimi xodimlari ko‘rsatilmoqda.</p>}
        <ul className="mb-4 max-h-80 divide-y divide-gray-100 overflow-y-auto rounded-xl border border-gray-100">
          {shown.length === 0 && <li className="px-3 py-6 text-center text-sm text-gray-500">Xodim topilmadi.</li>}
          {shown.map((e) => (
            <li key={e.id}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-gray-50">
                <input type="checkbox" checked={picked.has(e.id)} onChange={() => toggle(e.id)} className="h-4 w-4" />
                <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-gray-900">{e.name}</span>
                  <span className="block text-xs text-gray-500">{[e.departmentName, e.filialName].filter(Boolean).join(" · ")}</span></span>
              </label>
            </li>
          ))}
        </ul>
        <button type="button" className={primaryButton} disabled={busy || !paperId || picked.size === 0} onClick={() => void submit()}>
          <Send size={16} />Imtihon boşlaş{picked.size > 0 ? ` (${picked.size})` : ""}
        </button>
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-4">
        <h2 className="mb-3 text-base font-semibold text-gray-900">Tayinlangan imtihonlar</h2>
        {assignments.length === 0 ? (
          <p className="rounded-xl border border-dashed border-gray-200 px-3 py-10 text-center text-sm text-gray-500">Hali imtihon tayinlanmagan.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {assignments.map((a) => {
              const st = stateOf(a);
              return (
                <li key={a.id} className="flex items-center gap-3 py-3">
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-gray-900">{a.employeeName}</span>
                    <span className="block truncate text-xs text-gray-500">{a.paperTitle} · {a.departmentName ?? "—"} · {a.createdAt.slice(0, 10)}</span></span>
                  <Badge className={st.cls}>{st.label}</Badge>
                  {a.status === "pending" && <button type="button" className={secondaryButton} onClick={() => void cancel(a.id)} aria-label={`${a.employeeName} imtihonini bekor qilish`}><X size={14} /></button>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
    </div>
  );
}
