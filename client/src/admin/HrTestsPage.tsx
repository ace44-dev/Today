import { useCallback, useEffect, useMemo, useState } from "react";
import { ClipboardCheck, Pencil, Plus, Trash2 } from "lucide-react";
import {
  TEST_LEVELS, createTestQuestion, levelLabel, getHrStructure, getTestSummary, listTestQuestions, listTestResults, removeTestQuestion, updateTestQuestion,
  type HrDepartment, type TestQuestion, type TestQuestionInput, type TestResult, type TestSummaryRow,
} from "../services/hrApi";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, EmptyState, PageHeader, inputClass, primaryButton, secondaryButton } from "./ui";

const NO_LEVEL = "none";

/** HR: xodim testlari. Savollar banki (bölim va daraja bo'yicha) va topshirilgan testlar natijalari. */
export default function HrTestsPage() {
  const [tab, setTab] = useState<"bank" | "results">("bank");
  const [structure, setStructure] = useState<HrDepartment[]>([]);
  const [summary, setSummary] = useState<TestSummaryRow[]>([]);
  const [questions, setQuestions] = useState<TestQuestion[]>([]);
  const [results, setResults] = useState<TestResult[]>([]);
  const [departmentId, setDepartmentId] = useState<number | null>(null);
  const [level, setLevel] = useState<string>("");
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<TestQuestion | "new" | null>(null);

  const loadBank = useCallback(async () => {
    try {
      const [st, sm] = await Promise.all([getHrStructure(), getTestSummary()]);
      setStructure(st); setSummary(sm);
      setDepartmentId((current) => current ?? st[0]?.id ?? null);
    } catch (err) { setError((err as Error).message); }
  }, []);
  useEffect(() => { void loadBank(); }, [loadBank]);

  const loadQuestions = useCallback(async () => {
    if (departmentId === null) { setQuestions([]); return; }
    try { setQuestions(await listTestQuestions({ departmentId })); } catch (err) { setError((err as Error).message); }
  }, [departmentId]);
  useEffect(() => { void loadQuestions(); }, [loadQuestions]);
  useEffect(() => { if (tab === "results") listTestResults().then(setResults).catch((err: Error) => setError(err.message)); }, [tab]);

  const countOf = useMemo(() => {
    const map = new Map<number, number>();
    for (const row of summary) map.set(row.departmentId, (map.get(row.departmentId) ?? 0) + row.count);
    return map;
  }, [summary]);
  const shown = questions.filter((q) => level === "" || (level === NO_LEVEL ? q.level === null : q.level === level));
  const levelCount = (l: string | null) => questions.filter((q) => q.level === l).length;
  const refresh = async () => { await Promise.all([loadBank(), loadQuestions()]); };

  const remove = async (q: TestQuestion) => {
    if (!window.confirm("Savol bankdan olib tashlansinmi? Oldingi test natijalari saqlanadi.")) return;
    try { await removeTestQuestion(q.id); await refresh(); } catch (err) { setError((err as Error).message); }
  };

  return (
    <div>
      <PageHeader icon={<ClipboardCheck size={20} />} title="Xodim testlari" description="Bölimlar uçun savollar banki. Xodimga savollar bankdan tasodifiy tüşadi, variantlar aralaşadi." />
      <ErrorNote message={error} />
      <div className="mb-5 flex gap-1.5" role="tablist">
        {([["bank", "Savollar banki"], ["results", "Natijalar"]] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${tab === id ? "bg-gray-900 text-white" : "bg-white text-gray-600 hover:bg-gray-50"}`}>{label}</button>
        ))}
      </div>

      {tab === "bank" && (
        structure.length === 0 ? <EmptyState icon={<ClipboardCheck size={22} />} title="Bölimlar yöq" text="Avval Xodimlar bölimida xodim kartasida bölim qöşing." /> : (
          <div className="grid gap-5 lg:grid-cols-[240px_1fr]">
            <nav className="space-y-1" aria-label="Bölimlar">
              {structure.map((dep) => (
                <button key={dep.id} type="button" onClick={() => { setDepartmentId(dep.id); setLevel(""); }}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition-colors ${departmentId === dep.id ? "bg-gray-900 text-white" : "bg-white text-gray-700 hover:bg-gray-50"}`}>
                  <span className="truncate font-medium">{dep.name}</span>
                  <span className={`ml-2 text-xs ${departmentId === dep.id ? "text-gray-300" : "text-gray-400"}`}>{countOf.get(dep.id) ?? 0}</span>
                </button>
              ))}
            </nav>
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {[["", `Hammasi ${questions.length}`], ...TEST_LEVELS.filter((l) => levelCount(l) > 0).map((l) => [l, `${l} ${levelCount(l)}`]), ...(levelCount(null) > 0 ? [[NO_LEVEL, `Darajasiz ${levelCount(null)}`]] : [])].map(([id, label]) => (
                    <button key={id} type="button" onClick={() => setLevel(id)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${level === id ? "bg-green-700 text-white" : "bg-white text-gray-600 hover:bg-gray-50"}`}>{label}</button>
                  ))}
                </div>
                <button type="button" className={primaryButton} onClick={() => setDialog("new")} disabled={departmentId === null}><Plus size={15} />Savol qöşiş</button>
              </div>
              {shown.length === 0 ? <p className="rounded-2xl border border-dashed border-gray-200 px-4 py-10 text-center text-sm text-gray-500">Bu bölimda savol yöq. Test topşirilişi uçun kamida bitta savol kerak.</p> : (
                <ul className="space-y-2">
                  {shown.map((q) => (
                    <li key={q.id} className="rounded-2xl border border-gray-200 bg-white p-4">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm font-semibold text-gray-900">{q.level && <Badge className="mr-2 bg-blue-50 text-blue-700">{q.level}</Badge>}{q.text}</p>
                        <div className="flex shrink-0 gap-1">
                          <button type="button" className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100" aria-label="O‘zgartiriş" onClick={() => setDialog(q)}><Pencil size={15} /></button>
                          <button type="button" className="rounded-lg p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600" aria-label="Olib taşlaş" onClick={() => remove(q)}><Trash2 size={15} /></button>
                        </div>
                      </div>
                      <ol className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                        {q.options.map((o, i) => (
                          <li key={i} className={`rounded-lg px-2.5 py-1 ${i === q.correct ? "bg-green-50 font-semibold text-green-800" : "text-gray-600"}`}>{String.fromCharCode(65 + i)}. {o}</li>
                        ))}
                      </ol>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )
      )}

      {tab === "results" && (
        results.length === 0 ? <p className="rounded-2xl border border-dashed border-gray-200 px-4 py-10 text-center text-sm text-gray-500">Hali test topşirilmagan.</p> : (
          <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
            <table className="min-w-full text-sm">
              <thead><tr className="border-b border-gray-100 text-left text-xs text-gray-500">
                {["Xodim", "Bölim", "Test", "Natija", "Daraja", "Sana"].map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}
              </tr></thead>
              <tbody>
                {results.map((r) => (
                  <tr key={r.id} className="border-b border-gray-50 last:border-0">
                    <td className="px-4 py-2.5 font-medium text-gray-900">{r.employeeName}</td>
                    <td className="px-4 py-2.5 text-gray-600">{r.departmentName ?? "—"}</td>
                    <td className="px-4 py-2.5 text-gray-600">{r.kind === "probation" ? "Yakuniy" : "Davriy"}</td>
                    <td className="px-4 py-2.5"><b className={r.passed ? "text-green-700" : "text-red-600"}>{r.percent}%</b> <span className="text-gray-400">{r.correct}/{r.total}</span></td>
                    <td className="px-4 py-2.5 text-gray-700">{levelLabel(r.level)}</td>
                    <td className="px-4 py-2.5 text-gray-500">{r.finishedAt.slice(0, 10)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {dialog && departmentId !== null && (
        <QuestionDialog
          initial={dialog === "new" ? null : dialog} structure={structure} defaultDepartment={departmentId}
          onClose={() => setDialog(null)} onSaved={async () => { setDialog(null); await refresh(); }}
        />
      )}
    </div>
  );
}

function QuestionDialog({ initial, structure, defaultDepartment, onClose, onSaved }: {
  initial: TestQuestion | null; structure: HrDepartment[]; defaultDepartment: number; onClose: () => void; onSaved: () => Promise<void>;
}) {
  const [departmentId, setDepartmentId] = useState(initial?.departmentId ?? defaultDepartment);
  const [level, setLevel] = useState(initial?.level ?? "");
  const [text, setText] = useState(initial?.text ?? "");
  const [options, setOptions] = useState<string[]>(initial?.options ?? ["", "", "", ""]);
  const [correct, setCorrect] = useState(initial?.correct ?? 0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const setOption = (index: number, value: string) => setOptions((list) => list.map((o, i) => (i === index ? value : o)));
  const removeOption = (index: number) => {
    setOptions((list) => list.filter((_, i) => i !== index));
    setCorrect((c) => (c === index ? 0 : c > index ? c - 1 : c));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const body: TestQuestionInput = { departmentId, level: level || null, text: text.trim(), options: options.map((o) => o.trim()), correct };
    if (body.options.some((o) => !o)) { setError("Hamma variant to‘ldirilişi kerak"); return; }
    setBusy(true); setError("");
    try {
      if (initial) await updateTestQuestion(initial.id, body); else await createTestQuestion(body);
      await onSaved();
    } catch (err) { setError((err as Error).message); setBusy(false); }
  };

  return (
    <Dialog title={initial ? "Savolni o‘zgartiriş" : "Yangi savol"} description="To‘g‘ri javob yonidagi tugmani belgilang. Xodimga variantlar aralaşib tüşadi." onClose={onClose} onSubmit={submit} wide>
      <ErrorNote message={error} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Bölim</span>
          <select className={inputClass} value={departmentId} onChange={(e) => setDepartmentId(Number(e.target.value))}>
            {structure.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select></label>
        <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Daraja <span className="font-normal text-gray-400">(til fanlari uçun)</span></span>
          <select className={inputClass} value={level} onChange={(e) => setLevel(e.target.value)}>
            <option value="">Darajasiz</option>
            {TEST_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
          </select></label>
      </div>
      <label className="mt-3 block text-sm"><span className="mb-1 block font-medium text-gray-700">Savol</span>
        <textarea className={`${inputClass} h-20 py-2`} value={text} onChange={(e) => setText(e.target.value)} required minLength={3} maxLength={1000} /></label>
      <fieldset className="mt-3 space-y-2">
        <legend className="mb-1 text-sm font-medium text-gray-700">Variantlar</legend>
        {options.map((option, index) => (
          <div key={index} className="flex items-center gap-2">
            <input type="radio" name="correct" checked={correct === index} onChange={() => setCorrect(index)} aria-label={`${index + 1}-variant to‘g‘ri`} className="h-4 w-4 accent-green-700" />
            <input className={inputClass} value={option} onChange={(e) => setOption(index, e.target.value)} placeholder={`${String.fromCharCode(65 + index)} variant`} maxLength={300} required />
            {options.length > 2 && <button type="button" className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100" aria-label="Variantni olib taşlaş" onClick={() => removeOption(index)}><Trash2 size={15} /></button>}
          </div>
        ))}
        {options.length < 6 && <button type="button" className="text-sm font-semibold text-green-700 hover:underline" onClick={() => setOptions((l) => [...l, ""])}>+ Variant qöşiş</button>}
      </fieldset>
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className={secondaryButton} onClick={onClose}>Bekor qiliş</button>
        <button type="submit" className={primaryButton} disabled={busy}>{busy ? "Saqlanmoqda…" : "Saqlaş"}</button>
      </div>
    </Dialog>
  );
}
