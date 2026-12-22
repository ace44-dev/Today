import { useCallback, useEffect, useMemo, useState } from "react";
import { Search, Send, X } from "lucide-react";
import {
  assignExam, cancelExamAssignment, listAssignableEmployees, listExamAssignments, listExamPapers,
  type AssignableEmployee, type ExamAssignment, type ExamPaperChoice,
} from "../services/hrApi";
import { ErrorNote } from "./studentUi";
import { Badge, inputClass, primaryButton, secondaryButton } from "./ui";

const stateOf = (a: ExamAssignment) => {
  if (a.status === "pending") return { label: "Kutilmoqda", cls: "bg-amber-50 text-amber-700" };
  if (a.status === "started") return { label: "Topşirmoqda", cls: "bg-blue-50 text-blue-700" };
  if (a.needsGrading) return { label: "Baholanmoqda", cls: "bg-blue-50 text-blue-700" };
  return { label: `${a.score ?? 0} / ${a.maxScore ?? 0} ball`, cls: "bg-green-50 text-green-700" };
};

/** Fan va til imtihoni: savol tuzuvchi varag‘ini xodimlarga tayinlaydi; xodim Telegram Mini App'da topşiradi. */
export default function HrExamAssign({ onChanged }: { onChanged?: () => void }) {
  const [papers, setPapers] = useState<ExamPaperChoice[]>([]);
  const [employees, setEmployees] = useState<AssignableEmployee[]>([]);
  const [assignments, setAssignments] = useState<ExamAssignment[]>([]);
  const [paperId, setPaperId] = useState<number | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => listExamAssignments().then(setAssignments).catch((err: Error) => setError(err.message)), []);
  useEffect(() => {
    void listExamPapers().then(setPapers).catch((err: Error) => setError(err.message));
    void load();
  }, [load]);
  useEffect(() => {
    const timer = window.setTimeout(() => { listAssignableEmployees(search).then(setEmployees).catch((err: Error) => setError(err.message)); }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const paper = papers.find((p) => p.id === paperId) ?? null;
  const subjects = useMemo(() => [...new Set(papers.map((p) => p.subject))], [papers]);
  const toggle = (id: number) => setPicked((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  const submit = async () => {
    if (!paperId || picked.size === 0) return;
    setBusy(true); setError(""); setNote("");
    try {
      const r = await assignExam(paperId, [...picked]);
      setNote(`${r.created} ta xodimga tayinlandi${r.skipped ? `, ${r.skipped} tasida bu imtihon allaqachon kutilmoqda` : ""}.`);
      setPicked(new Set()); await load(); onChanged?.();
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };
  const cancel = async (id: number) => {
    try { await cancelExamAssignment(id); await load(); } catch (err) { setError((err as Error).message); }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="rounded-2xl border border-gray-200 bg-white p-4">
        <h2 className="mb-3 text-base font-semibold text-gray-900">Fan imtihonini tayinlaş</h2>
        <ErrorNote message={error} />
        {note && <p className="mb-3 rounded-xl bg-green-50 px-3 py-2 text-sm text-green-700">{note}</p>}
        <label className="mb-1 block text-sm font-semibold text-gray-700" htmlFor="exam-paper">Imtihon varag‘i</label>
        <select id="exam-paper" className={`${inputClass} mb-1`} value={paperId ?? ""} onChange={(e) => { setPaperId(e.target.value ? Number(e.target.value) : null); setPicked(new Set()); }}>
          <option value="">Nashr qilingan varaqni tanlang</option>
          {subjects.map((subject) => (
            <optgroup key={subject} label={subject}>
              {papers.filter((p) => p.subject === subject).map((p) => <option key={p.id} value={p.id} disabled={Boolean(p.unsupported)}>{p.title}{p.durationMin ? ` · ${p.durationMin} daq` : ""}</option>)}
            </optgroup>
          ))}
        </select>
        {papers.length === 0 && <p className="mb-3 text-xs text-gray-500">Nashr qilingan xodim varag‘i yo‘q. «Fan imtihonlari» bölimida varaq yarating va nashr qiling.</p>}
        {paper && <p className="mb-3 text-xs text-gray-500">{paper.skills.join(", ")}{paper.unsupported ? ` · ${paper.unsupported}` : ""}</p>}
        <div className="relative mb-3 mt-3">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input className={`${inputClass} pl-9`} placeholder="Xodim ismi bo‘yicha qidirish" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Xodimni qidirish" />
        </div>
        <ul className="mb-4 max-h-80 divide-y divide-gray-100 overflow-y-auto rounded-xl border border-gray-100">
          {employees.length === 0 && <li className="px-3 py-6 text-center text-sm text-gray-500">Xodim topilmadi.</li>}
          {employees.map((e) => (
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
          <Send size={16} />Imtihonni tayinlaş{picked.size > 0 ? ` (${picked.size})` : ""}
        </button>
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-4">
        <h2 className="mb-3 text-base font-semibold text-gray-900">Tayinlangan fan imtihonlari</h2>
        {assignments.length === 0 ? (
          <p className="rounded-xl border border-dashed border-gray-200 px-3 py-10 text-center text-sm text-gray-500">Hali fan imtihoni tayinlanmagan.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {assignments.map((a) => {
              const st = stateOf(a);
              return (
                <li key={a.id} className="flex items-center gap-3 py-3">
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-gray-900">{a.employeeName}</span>
                    <span className="block truncate text-xs text-gray-500">{a.paperTitle} · {a.subject} · {a.createdAt.slice(0, 10)}</span></span>
                  <Badge className={st.cls}>{st.label}</Badge>
                  {a.status === "pending" && <button type="button" className={secondaryButton} onClick={() => void cancel(a.id)} aria-label={`${a.employeeName} imtihonini bekor qilish`}><X size={14} /></button>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
