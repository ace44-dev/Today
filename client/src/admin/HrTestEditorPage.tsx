import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowDown, ArrowLeft, ArrowUp, ClipboardCheck, Copy, Download, Eye, FileUp, ImagePlus, Loader2, Plus, Trash2, X } from "lucide-react";
import { downloadQuestionTemplate, openCheckSheet } from "../components/questionFiles";
import {
  TEST_LEVELS, getHrStructure, getTestPaper, importTestQuestions, getTestPaperStats, saveTestPaperQuestions, updateTestPaper,
  PURPOSE_LABEL, type PaperPurpose, type PaperQuestion, type PaperStats, type PaperStatus, type QuestionKind, type TestPaperFull,
} from "../services/hrApi";
import { UPLOAD_LIMIT_MB, uploadFile } from "../services/siteApi";
import { hrPath } from "../services/subdomains";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, inputClass, primaryButton, secondaryButton } from "./ui";

type Draft = PaperQuestion & { key: string };
let counter = 0;
const nextKey = () => `q${Date.now()}-${counter++}`;
const blank = (): Draft => ({ key: nextKey(), level: null, text: "", options: ["", "", "", ""], correct: 0, imageUrl: null, explanation: null, kind: "mcq", answer: null });
const KIND_LABEL: Record<QuestionKind, string> = { mcq: "Variantli", short: "Qisqa javob", open: "Yozma" };
const STATUS_LABEL: Record<PaperStatus, string> = { draft: "Qoralama", published: "Nashr qilingan", archived: "Arxiv" };
const toDrafts = (paper: TestPaperFull): Draft[] => paper.questions.map((q) => ({ ...q, key: `id${q.id}` }));
const isReady = (q: PaperQuestion) => {
  if (q.text.trim().length < 3) return false;
  if (q.kind === "short") return !!q.answer?.split(/[;\n|]/).some((a) => a.trim());
  if (q.kind === "open") return true;
  return q.options.every((o) => o.trim()) && q.correct < q.options.length;
};
const strip = (draft: Draft): PaperQuestion => {
  const kind = draft.kind ?? "mcq";
  return {
    id: draft.id, level: draft.level, kind, imageUrl: draft.imageUrl, text: draft.text.trim(), explanation: draft.explanation?.trim() || null,
    correct: kind === "mcq" ? draft.correct : 0, options: kind === "mcq" ? draft.options.map((o) => o.trim()) : [], answer: kind === "mcq" ? null : draft.answer?.trim() || null,
  };
};

/** HR: test muharriri. Savollar butun ro'yxat bilan saqlanadi; nashr qilingan test xodimlarga tasodifiy tüşadi. */
export default function HrTestEditorPage() {
  const id = Number(useParams().id);
  const [paper, setPaper] = useState<TestPaperFull | null>(null);
  const [questions, setQuestions] = useState<Draft[]>([]);
  const [stats, setStats] = useState<PaperStats | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [preview, setPreview] = useState(false);
  const [saved, setSaved] = useState("");
  const [importing, setImporting] = useState(false);
  const [importNote, setImportNote] = useState("");
  const [review, setReview] = useState<Set<string>>(new Set());
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const [p, s] = await Promise.all([getTestPaper(id), getTestPaperStats(id)]);
      setPaper(p); setQuestions(toDrafts(p)); setStats(s); setDirty(false); setError("");
    } catch (err) { setError((err as Error).message); }
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  // Saqlanmagan o'zgarish bilan sahifani yopishdan ogohlantirish.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const rate = useMemo(() => new Map((stats?.questions ?? []).map((q) => [q.qid, q])), [stats]);
  const change = (key: string, patch: Partial<Draft>) => { setQuestions((list) => list.map((q) => (q.key === key ? { ...q, ...patch } : q))); setDirty(true); };
  const move = (index: number, delta: number) => {
    setQuestions((list) => { const next = [...list]; const j = index + delta; if (j < 0 || j >= next.length) return list; [next[index], next[j]] = [next[j], next[index]]; return next; });
    setDirty(true);
  };
  const remove = (key: string) => { setQuestions((list) => list.filter((q) => q.key !== key)); setDirty(true); };
  const duplicate = (index: number) => {
    setQuestions((list) => { const copy = { ...list[index], key: nextKey(), id: undefined }; return [...list.slice(0, index + 1), copy, ...list.slice(index + 1)]; });
    setDirty(true);
  };
  const importFile = async (file?: File) => {
    if (!file) return;
    setImporting(true); setError(""); setImportNote("");
    try {
      const result = await importTestQuestions(file);
      const added: Draft[] = result.questions.map((q) => ({ key: nextKey(), level: q.level, text: q.text, options: q.options, correct: q.correct, imageUrl: null, explanation: q.explanation, kind: "mcq", answer: null }));
      setQuestions((list) => [...list, ...added]);
      setReview((prev) => { const next = new Set(prev); result.questions.forEach((q, i) => { if (q.needsReview) next.add(added[i].key); }); return next; });
      setDirty(true);
      setImportNote(`${added.length} ta savol qo‘şildi${result.skipped ? `, ${result.skipped} tasi yaroqsiz bölgani uçun ötkazildi` : ""}.${result.needsReview ? ` ${result.needsReview} tasining javobini tekşiring (sariq belgi).` : ""} Saqlaş tugmasini bosmaguncha saqlanmaydi.`);
    } catch (err) { setError((err as Error).message); } finally { setImporting(false); if (fileRef.current) fileRef.current.value = ""; }
  };
  const add = () => { const q = blank(); setQuestions((list) => [...list, q]); setOpen(q.key); setDirty(true); };

  const save = async (): Promise<boolean> => {
    const bad = questions.findIndex((q) => !isReady(q));
    if (bad >= 0) { setError(`${bad + 1}-savol to‘liq emas: savol matni va hamma variant to‘ldirilişi kerak.`); setOpen(questions[bad].key); return false; }
    setBusy(true); setError("");
    try {
      const p = await saveTestPaperQuestions(id, questions.map(strip));
      setPaper(p); setQuestions(toDrafts(p)); setDirty(false); setSaved("Saqlandi"); setTimeout(() => setSaved(""), 2500);
      return true;
    } catch (err) { setError((err as Error).message); return false; } finally { setBusy(false); }
  };
  const setStatus = async (status: PaperStatus) => {
    if (dirty && !(await save())) return;
    try { await updateTestPaper(id, { status }); await load(); } catch (err) { setError((err as Error).message); }
  };

  if (!paper) return <div>{error ? <ErrorNote message={error} /> : <p className="text-sm text-gray-500">Yuklanmoqda…</p>}</div>;
  const published = paper.status === "published";

  return (
    <div>
      <Link to={hrPath("/tests")} className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-gray-600 hover:text-gray-900"><ArrowLeft size={15} />Testlar</Link>
      <ErrorNote message={error} />

      <Settings paper={paper} onSaved={load} onError={setError} />

      {stats && stats.taken > 0 && (
        <p className="mb-4 rounded-xl bg-white px-4 py-2.5 text-sm text-gray-700">
          <b>{stats.taken}</b> marta topşirilgan · o‘rtacha <b>{stats.avgPercent}%</b> · o‘tganlar <b>{stats.passRate}%</b>
        </p>
      )}

      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-base font-bold text-gray-900">Savollar <span className="font-medium text-gray-500">({questions.length})</span></h2>
        <button type="button" className={secondaryButton} onClick={() => setPreview(true)} disabled={questions.length === 0}><Eye size={15} />Körib çiqiş</button>
      </div>

      {questions.length === 0 && <p className="mb-3 rounded-2xl border border-dashed border-gray-200 px-4 py-10 text-center text-sm text-gray-500">Hali savol yöq. «Savol qöşiş» tugmasini bosing.</p>}
      <ol className="space-y-2">
        {questions.map((q, index) => (
          <QuestionCard key={q.key} q={q} index={index} total={questions.length} open={open === q.key} stat={q.id ? rate.get(q.id) : undefined} needsReview={review.has(q.key)}
            onToggle={() => setOpen(open === q.key ? null : q.key)} onChange={(patch) => change(q.key, patch)}
            onMove={(d) => move(index, d)} onRemove={() => remove(q.key)} onDuplicate={() => duplicate(index)} onError={setError} />
        ))}
      </ol>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className={secondaryButton} onClick={add}><Plus size={16} />Savol qöşiş</button>
        <input ref={fileRef} type="file" accept=".pdf,.docx,.txt,.xlsx,.csv" className="hidden" onChange={(e) => void importFile(e.target.files?.[0])} />
        <button type="button" className={secondaryButton} disabled={importing} onClick={() => fileRef.current?.click()}>
          {importing ? <Loader2 size={16} className="animate-spin" /> : <FileUp size={16} />}{importing ? "Öqilmoqda…" : "Fayldan yükleş"}
        </button>
        <button type="button" className={secondaryButton} onClick={() => { downloadQuestionTemplate().catch((e: Error) => setError(e.message)); }}><Download size={16} />Namuna</button>
        <button type="button" className={secondaryButton} disabled={!questions.some((q) => (q.kind ?? "mcq") === "mcq" && q.text.trim())}
          onClick={() => setError(openCheckSheet(paper?.title ?? "Test", questions.filter((q) => (q.kind ?? "mcq") === "mcq")) ?? "")}><ClipboardCheck size={16} />Tekşiriş</button>
        <span className="text-xs text-gray-500">PDF, Word, TXT (AI öqiydi) yoki Excel: Savol, A, B, C, D, To‘g‘ri javob</span>
      </div>
      {importNote && <p className="mt-2 rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800">{importNote}</p>}

      <div className="sticky bottom-3 z-20 mt-6 rounded-2xl border border-gray-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur">
        <div className="flex flex-wrap items-center gap-3">
          <Badge className={published ? "bg-green-50 text-green-700" : "bg-amber-50 text-amber-700"}>{STATUS_LABEL[paper.status]}</Badge>
          <span className="text-sm text-gray-500">{saved || (dirty ? "Saqlanmagan özgarişlar bor" : "")}</span>
          <span className="ml-auto flex gap-2">
            {published
              ? <button type="button" className={secondaryButton} disabled={busy} onClick={() => void setStatus("draft")}>Nashrdan oliş</button>
              : <button type="button" className={secondaryButton} disabled={busy || questions.length === 0} onClick={() => void setStatus("published")}>Nashr qiliş</button>}
            <button type="button" className={primaryButton} disabled={busy || !dirty} onClick={() => void save()}>{busy ? "Saqlanmoqda…" : "Saqlaş"}</button>
          </span>
        </div>
      </div>
      {preview && <Preview paper={paper} questions={questions.filter(isReady)} onClose={() => setPreview(false)} />}
    </div>
  );
}

function Settings({ paper, onSaved, onError }: { paper: TestPaperFull; onSaved: () => Promise<void>; onError: (m: string) => void }) {
  const [title, setTitle] = useState(paper.title);
  const [description, setDescription] = useState(paper.description ?? "");
  const [duration, setDuration] = useState(paper.durationMin ? String(paper.durationMin) : "");
  const [pass, setPass] = useState(paper.passPercent ? String(paper.passPercent) : "");
  const [count, setCount] = useState(paper.questionCount ? String(paper.questionCount) : "");
  const [purpose, setPurpose] = useState<PaperPurpose>(paper.purpose);
  const [positionId, setPositionId] = useState<number | null>(paper.positionId);
  const [positions, setPositions] = useState<Array<{ id: number; name: string }>>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => { getHrStructure().then((deps) => setPositions(deps.find((d) => d.id === paper.departmentId)?.positions ?? [])).catch(() => undefined); }, [paper.departmentId]);
  const changed = purpose !== paper.purpose || positionId !== paper.positionId || title !== paper.title || description !== (paper.description ?? "") || duration !== (paper.durationMin ? String(paper.durationMin) : "")
    || pass !== (paper.passPercent ? String(paper.passPercent) : "") || count !== (paper.questionCount ? String(paper.questionCount) : "");
  const digits = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => set(e.target.value.replace(/\D/g, ""));

  const save = async () => {
    setBusy(true);
    try {
      await updateTestPaper(paper.id, {
        title: title.trim(), description: description.trim(), purpose, positionId,
        durationMin: duration ? Number(duration) : null, passPercent: pass ? Number(pass) : null, questionCount: count ? Number(count) : null,
      });
      await onSaved();
    } catch (err) { onError((err as Error).message); } finally { setBusy(false); }
  };

  return (
    <section className="mb-5 rounded-2xl border border-gray-200 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <input className="min-w-0 flex-1 border-0 bg-transparent p-0 text-xl font-bold text-gray-900 outline-none focus:ring-0" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Test nomi" maxLength={160} />
        <span className="text-sm text-gray-500">{paper.departmentName}</span>
      </div>
      <textarea className={`${inputClass} h-16 py-2`} placeholder="Qisqa tavsif (ixtiyoriy)" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} aria-label="Tavsif" />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Qaysi maqsadda</span>
          <select className={inputClass} value={purpose} onChange={(e) => setPurpose(e.target.value as PaperPurpose)}>
            {(Object.keys(PURPOSE_LABEL) as PaperPurpose[]).map((p) => <option key={p} value={p}>{p === "hiring" ? "Ishga qabul (sinov yakunida)" : "Davriy (ishga kirgandan keyin)"}</option>)}
          </select></label>
        <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Kimga <span className="font-normal text-gray-400">(lavozim)</span></span>
          <select className={inputClass} value={positionId ?? ""} onChange={(e) => setPositionId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">Bölimning hammasi</option>{positions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></label>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Vaqt (daqiqa)</span>
          <input className={inputClass} inputMode="numeric" value={duration} onChange={digits(setDuration)} placeholder="Cheklovsiz" /></label>
        <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Ötiş foizi</span>
          <input className={inputClass} inputMode="numeric" value={pass} onChange={digits(setPass)} placeholder="Umumiy sozlamadan" /></label>
        <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Xodimga tüşadigan savollar</span>
          <input className={inputClass} inputMode="numeric" value={count} onChange={digits(setCount)} placeholder="Umumiy sozlamadan" /></label>
      </div>
      {changed && <div className="mt-3 flex justify-end"><button type="button" className={primaryButton} disabled={busy || title.trim().length < 2} onClick={() => void save()}>{busy ? "Saqlanmoqda…" : "Sozlamalarni saqlaş"}</button></div>}
    </section>
  );
}

function ImageField({ value, onChange, onError }: { value: string | null; onChange: (url: string | null) => void; onError: (m: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (file?: File) => {
    if (!file) return;
    if (file.size > UPLOAD_LIMIT_MB.image * 1024 * 1024) { onError(`Rasm ${UPLOAD_LIMIT_MB.image} MB dan oşmasligi kerak`); return; }
    setBusy(true);
    try { onChange((await uploadFile("image", file)).url); } catch (err) { onError((err as Error).message); } finally { setBusy(false); if (ref.current) ref.current.value = ""; }
  };
  return (
    <div>
      <input ref={ref} type="file" accept="image/*" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
      {value ? (
        <div className="relative inline-block">
          <img src={value} alt="Savol rasmi" className="max-h-40 rounded-xl border border-gray-200" />
          <button type="button" aria-label="Rasmni olib taşlaş" className="absolute right-1.5 top-1.5 rounded-full bg-white/90 p-1 text-gray-700 shadow hover:text-red-600" onClick={() => onChange(null)}><X size={14} /></button>
        </div>
      ) : (
        <button type="button" className={secondaryButton} disabled={busy} onClick={() => ref.current?.click()}><ImagePlus size={15} />{busy ? "Yuklanmoqda…" : "Rasm qöşiş"}</button>
      )}
    </div>
  );
}

type CardProps = {
  q: Draft; index: number; total: number; open: boolean; needsReview?: boolean; stat?: { shown: number; correctRate: number };
  onToggle: () => void; onChange: (patch: Partial<Draft>) => void; onMove: (delta: number) => void; onRemove: () => void; onDuplicate: () => void; onError: (m: string) => void;
};

function QuestionCard({ q, index, total, open, needsReview, stat, onToggle, onChange, onMove, onRemove, onDuplicate, onError }: CardProps) {
  const setOption = (i: number, value: string) => onChange({ options: q.options.map((o, k) => (k === i ? value : o)) });
  const dropOption = (i: number) => onChange({ options: q.options.filter((_, k) => k !== i), correct: q.correct === i ? 0 : q.correct > i ? q.correct - 1 : q.correct });
  const ready = isReady(q);

  return (
    <li className={`rounded-2xl border bg-white ${open ? "border-green-300" : "border-gray-200"}`}>
      <div className="flex items-center gap-2 px-3 py-2.5">
        <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={onToggle} aria-expanded={open}>
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-gray-100 text-xs font-bold text-gray-600">{index + 1}</span>
          <span className={`min-w-0 flex-1 truncate text-sm ${q.text.trim() ? "text-gray-900" : "italic text-gray-400"}`}>{q.text.trim() || "Yangi savol"}</span>
        </button>
        {needsReview && <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-800" title="AI javobni o‘zi topdi yoki ishonchi past: tekşiring">Tekşiring</span>}
        {q.kind && q.kind !== "mcq" && <Badge className="bg-violet-50 text-violet-700">{KIND_LABEL[q.kind]}</Badge>}
        {q.level && <Badge className="bg-blue-50 text-blue-700">{q.level}</Badge>}
        {q.imageUrl && <ImagePlus size={14} className="text-gray-400" aria-label="Rasmli" />}
        {stat && <span className={`text-xs font-semibold ${stat.correctRate < 40 ? "text-red-600" : "text-gray-500"}`} title={`${stat.shown} marta körsatilgan`}>{stat.correctRate}% to‘g‘ri</span>}
        {!ready && <span className="text-xs font-semibold text-amber-600">To‘liq emas</span>}
        <span className="flex shrink-0">
          <button type="button" className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 disabled:opacity-30" aria-label="Yuqoriga" disabled={index === 0} onClick={() => onMove(-1)}><ArrowUp size={15} /></button>
          <button type="button" className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 disabled:opacity-30" aria-label="Pastga" disabled={index === total - 1} onClick={() => onMove(1)}><ArrowDown size={15} /></button>
          <button type="button" className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100" aria-label="Nusxa" onClick={onDuplicate}><Copy size={15} /></button>
          <button type="button" className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600" aria-label="Savolni öçiriş" onClick={onRemove}><Trash2 size={15} /></button>
        </span>
      </div>
      {open && (
        <div className="space-y-3 border-t border-gray-100 px-4 py-4">
          <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Savol</span>
            <textarea className={`${inputClass} h-20 py-2`} value={q.text} onChange={(e) => onChange({ text: e.target.value })} maxLength={1000} /></label>
          <ImageField value={q.imageUrl} onChange={(url) => onChange({ imageUrl: url })} onError={onError} />
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Savol turi">
            {(Object.keys(KIND_LABEL) as QuestionKind[]).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={(q.kind ?? "mcq") === k} onClick={() => onChange({ kind: k })}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${(q.kind ?? "mcq") === k ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}>{KIND_LABEL[k]}</button>
            ))}
          </div>
          {q.kind === "short" && (
            <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">To‘g‘ri javoblar <span className="font-normal text-gray-400">(bir nechtasini ; bilan ajrating, katta-kiçik harf farq qilmaydi)</span></span>
              <input className={inputClass} value={q.answer ?? ""} onChange={(e) => onChange({ answer: e.target.value })} maxLength={1000} placeholder="Masalan: Toşkent; Tashkent" /></label>
          )}
          {q.kind === "open" && (
            <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Baholovçiga ko‘rsatma <span className="font-normal text-gray-400">(namuna javob yoki mezon, xodimga körsatilmaydi)</span></span>
              <textarea className={`${inputClass} h-20 py-2`} value={q.answer ?? ""} onChange={(e) => onChange({ answer: e.target.value })} maxLength={1000} placeholder="Yaxşi javobda nimalar bölişi kerak" /></label>
          )}
          {(q.kind ?? "mcq") === "mcq" && <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-medium text-gray-700">Variantlar <span className="font-normal text-gray-400">(to‘g‘risini belgilang, xodimga aralaşib tüşadi)</span></legend>
            {q.options.map((option, i) => (
              <div key={i} className="flex items-center gap-2">
                <input type="radio" name={`c-${q.key}`} checked={q.correct === i} onChange={() => onChange({ correct: i })} aria-label={`${i + 1}-variant to‘g‘ri`} className="h-4 w-4 accent-green-700" />
                <input className={inputClass} value={option} onChange={(e) => setOption(i, e.target.value)} placeholder={`${String.fromCharCode(65 + i)} variant`} maxLength={300} />
                {q.options.length > 2 && <button type="button" className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100" aria-label="Variantni olib taşlaş" onClick={() => dropOption(i)}><X size={15} /></button>}
              </div>
            ))}
            {q.options.length < 6 && <button type="button" className="text-sm font-semibold text-green-700 hover:underline" onClick={() => onChange({ options: [...q.options, ""] })}>+ Variant qöşiş</button>}
          </fieldset>}
          <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
            <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Daraja <span className="font-normal text-gray-400">(til)</span></span>
              <select className={inputClass} value={q.level ?? ""} onChange={(e) => onChange({ level: e.target.value || null })}>
                <option value="">Darajasiz</option>{TEST_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
              </select></label>
            <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Izoh <span className="font-normal text-gray-400">(xato qilganda körsatiladi)</span></span>
              <input className={inputClass} value={q.explanation ?? ""} onChange={(e) => onChange({ explanation: e.target.value })} maxLength={500} placeholder="To‘g‘ri javob nima uçun" /></label>
          </div>
        </div>
      )}
    </li>
  );
}

/** Xodim ko'radigan ko'rinishga yaqin oldindan ko'rish (aralashtirishsiz). */
function Preview({ paper, questions, onClose }: { paper: TestPaperFull; questions: Draft[]; onClose: () => void }) {
  const [i, setI] = useState(0);
  const q = questions[i];
  return (
    <Dialog title={paper.title} description={`${i + 1} / ${questions.length}${paper.durationMin ? ` · ${paper.durationMin} daqiqa` : ""}`} onClose={onClose}>
      {!q ? <p className="text-sm text-gray-500">Körsatiladigan to‘liq savol yöq.</p> : (
        <div>
          {q.level && <Badge className="mb-2 bg-blue-50 text-blue-700">{q.level}</Badge>}
          <p className="text-lg font-semibold text-gray-900">{q.text}</p>
          {q.imageUrl && <img src={q.imageUrl} alt="" className="mt-3 max-h-48 rounded-xl border border-gray-200" />}
          {q.kind === "short" && <p className="mt-4 rounded-xl border border-dashed border-gray-300 px-3 py-2.5 text-sm text-gray-500">Xodim qisqa javob yozadi. To‘g‘ri: <b className="text-green-700">{q.answer}</b></p>}
          {q.kind === "open" && <p className="mt-4 rounded-xl border border-dashed border-gray-300 px-3 py-6 text-sm text-gray-500">Xodim kengaytirilgan yozma javob yozadi. Baholovçi tekşiradi.</p>}
          <ul className="mt-4 space-y-2">
            {(q.kind ?? "mcq") !== "mcq" ? [] : q.options.map((o, k) => (
              <li key={k} className={`rounded-xl border px-3 py-2.5 text-sm ${k === q.correct ? "border-green-300 bg-green-50 text-green-900" : "border-gray-200 text-gray-800"}`}>
                <b className="mr-2">{String.fromCharCode(65 + k)}</b>{o}{k === q.correct && <span className="ml-2 text-xs font-semibold text-green-700">to‘g‘ri</span>}
              </li>
            ))}
          </ul>
          {q.explanation && <p className="mt-3 rounded-xl bg-gray-50 px-3 py-2 text-sm text-gray-600">Izoh: {q.explanation}</p>}
          <div className="mt-5 flex justify-between">
            <button type="button" className={secondaryButton} disabled={i === 0} onClick={() => setI(i - 1)}>Orqaga</button>
            <button type="button" className={primaryButton} disabled={i === questions.length - 1} onClick={() => setI(i + 1)}>Keyingisi</button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
