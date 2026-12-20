import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { CircleHelp, ClipboardPaste, Download, Pencil, Plus, RefreshCw, Trash2, Upload, X } from "lucide-react";
import {
  createExamQuestion,
  deleteExamQuestion,
  getExamQuestionsPage,
  getExamSubjects,
  setExamSizes,
  importExamQuestions,
  updateExamQuestion,
  type ExamQuestion,
  type ExamSubject,
} from "../services/academicApi";
import { Pagination, SearchBox } from "./listControls";
import { useDebounced, usePagedList } from "./usePagedList";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, EmptyState, PageHeader, inputClass, primaryButton, secondaryButton } from "./ui";

const LEVEL_NAMES = ["1-bosqich (oson)", "2-bosqiç (örta)", "3-bosqich (murakkab)"];
const REQUIRED_PER_LEVEL = 5; // server ham shuni talab qiladi (har bosqichda kamida 5; test 15 tagacha oladi)

/** Matn formati namunasi: muallif Word yoki Telegramdan shu ko'rinishda nusxalaydi. */
const SAMPLE_TEXT = `1-bosqich
1. Kuchning SI birligi?
A) Joul
*B) Nyuton
C) Vatt
D) Paskal

2. Massaning SI birligi?
A) Kilogramm
B) Gramm
C) Tonna
D) Milligramm
Javob: A

2-bosqich
1. Tezlikni topish formulasi?
A) v = s * t
*B) v = s / t
C) v = t / s
D) v = s + t
`;

function downloadSample() {
  const url = URL.createObjectURL(new Blob([SAMPLE_TEXT], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "savollar-namuna.txt";
  link.click();
  URL.revokeObjectURL(url);
}

/** CEFR/IELTS kursi uçun qabul savol banki emas, skill varağı (Listening, Reading, Writing) bilan öttadi. */
const SKILL_ENTRANCE: Record<string, { slug: string; text: string }> = {
  IELTS: { slug: "ielts", text: "IELTS kursini tanlagan abituriyent bu bankdan emas, skill varağidan (Listening, Reading, Writing) imtihon topşiradi." },
  "Ingliz tili": { slug: "ingliz-tili", text: "Bu bank General English va Speaking uçun. CEFR kursini tanlagan abituriyent skill varağidan (Listening, Reading, Writing) topşiradi." },
};

/** Testga har bosqichdan nechta savol tushishini belgilaydi. Bankda kam bo'lsa, borichasi olinadi. */
function SizesEditor({ subject, sizes, onSaved }: { subject: string; sizes: number[]; onSaved: () => void }) {
  const [draft, setDraft] = useState<string[]>(() => sizes.map(String));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const numbers = draft.map(Number);
  const valid = numbers.length === sizes.length && numbers.every((n) => Number.isInteger(n) && n >= 1 && n <= 200);
  const changed = numbers.some((n, index) => n !== sizes[index]);

  async function save() {
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      await setExamSizes(subject, numbers);
      setSaved(true);
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Saqlab bölmadi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-700">
      <b>Testga tüşadigan savollar:</b>
      {LEVEL_NAMES.map((name, index) => (
        <label key={name} className="flex items-center gap-2">
          {index + 1}-bosqiç
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={200}
            value={draft[index]}
            onChange={(event) => {
              setSaved(false);
              setDraft((current) => current.map((value, position) => (position === index ? event.target.value : value)));
            }}
            className="w-16 rounded-lg border border-gray-300 px-2 py-1.5 text-center"
            aria-label={`${name}: savollar soni`}
          />
        </label>
      ))}
      {!valid && <span className="font-semibold text-red-600">1 dan 200 gacha butun son kiriting</span>}
      {saved && !changed && <span className="font-semibold text-green-700">Saqlandi ✓</span>}
      <button type="button" disabled={!valid || !changed || busy} onClick={() => void save()} className="ml-auto rounded-lg bg-green-600 px-4 py-1.5 font-semibold text-white disabled:opacity-40">
        {busy ? "Saqlanmoqda…" : "Saqlaş"}
      </button>
      {error && <span className="w-full text-red-600">{error}</span>}
    </div>
  );
}

export default function QuestionsPage() {
  const [subjects, setSubjects] = useState<ExamSubject[]>([]);
  const [subject, setSubject] = useState<string>("");
  const [level, setLevel] = useState(1);
  const [actionError, setActionError] = useState("");
  const [editing, setEditing] = useState<ExamQuestion | "new" | null>(null);
  const [notice, setNotice] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [importing, setImporting] = useState(false);
  const [pasting, setPasting] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const search = useDebounced(query.trim());

  const list = usePagedList<ExamQuestion>(
    (page, pageSize) =>
      getExamQuestionsPage({ subject, level, q: search, active: showArchived ? "" : "true", page, pageSize }),
    [subject, level, search, showArchived],
    20,
    Boolean(subject),
  );
  const { items: visible, loading, total } = list;
  const error = actionError || list.error;

  const loadSubjects = useCallback(async () => {
    try {
      const names = await getExamSubjects();
      setSubjects(names);
      setSubject((current) => current || names[0]?.subject || "");
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Fanlarni yuklab bölmadi.");
    }
  }, []);

  useEffect(() => {
    void loadSubjects();
  }, [loadSubjects]);

  const refresh = useCallback(async () => {
    setActionError("");
    await loadSubjects();
    list.reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadSubjects, list.reload]);

  const current = subjects.find((item) => item.subject === subject);

  async function toggleActive(question: ExamQuestion) {
    setActionError("");
    try {
      await updateExamQuestion(question.id, { isActive: !question.isActive });
      await refresh();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Savolni yangilab bölmadi.");
    }
  }

  async function removeQuestion(question: ExamQuestion) {
    if (!window.confirm(`“${question.prompt.slice(0, 80)}” savolini öçirasizmi?`)) return;
    setActionError("");
    try {
      await deleteExamQuestion(question.id);
      await refresh();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Savolni öçirib bölmadi.");
    }
  }

  async function runImport(file: File) {
    setImporting(true);
    setActionError("");
    setNotice("");
    try {
      const result = await importExamQuestions(file, { subject, level });
      setNotice(
        result.failed === 0
          ? `${result.created} ta savol yuklandi.`
          : `${result.created} ta saqlandi, ${result.failed} ta xato: ${result.errors.slice(0, 3).join("; ")}${result.errors.length > 3 ? "…" : ""}`,
      );
      await refresh();
      return result;
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Yuklashda xato.");
      return null;
    } finally {
      setImporting(false);
    }
  }

  async function onImportFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) await runImport(file);
  }

  return (
    <div className="admin-page">
      <PageHeader
        icon={<CircleHelp size={24} />}
        title="Qabul testi savollari"
        description={`Qabul daraja testi: 3 bosqiç, har bosqiçda kamida ${REQUIRED_PER_LEVEL} ta faol savol. Savollar kurslardagi fanlar böyiça.`}
        actions={<>
          <input
            ref={fileInput}
            type="file"
            accept=".txt,.json,.csv"
            className="hidden"
            onChange={(e) => void onImportFile(e)}
          />
          <button type="button" disabled={!subject} onClick={() => setPasting(true)} className={secondaryButton}>
            <ClipboardPaste size={16} /> Matndan yuklaş
          </button>
          <button type="button" disabled={importing || !subject} onClick={() => fileInput.current?.click()} className={secondaryButton}>
            <Upload size={16} /> {importing ? "Yuklanmoqda…" : "Fayldan yuklaş"}
          </button>
          <button type="button" onClick={() => void refresh()} aria-label="Yangilaş" title="Yangilaş" className={secondaryButton}><RefreshCw size={16} /></button>
          <button type="button" onClick={() => setEditing("new")} disabled={!subject} className={primaryButton}><Plus size={16} /> Yangi savol</button>
                </>}
      />

      <ErrorNote message={error} />
      {notice && <p className="mb-4 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{notice}</p>}

      <div className="mb-4 flex flex-wrap gap-2">
        {subjects.map((item) => (
          <button
            key={item.subject}
            type="button"
            aria-pressed={subject === item.subject}
            onClick={() => { setSubject(item.subject); setLevel(1); }}
            className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${subject === item.subject ? "border-green-600 bg-green-600 text-white" : "border-gray-200 bg-white text-gray-700 hover:bg-green-50"}`}
          >
            {item.subject}{!item.ready && <span title="Savollar yetarli emas" className="ml-1.5 text-orange-400">●</span>}
          </button>
        ))}
      </div>

      {SKILL_ENTRANCE[subject] && (
        <p className="mb-4 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-900">
          {SKILL_ENTRANCE[subject].text}{" "}
          <Link to={`/author/exams/${SKILL_ENTRANCE[subject].slug}`} className="font-semibold underline">Qabul varağini ochiş</Link>
        </p>
      )}

      {current && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {LEVEL_NAMES.map((name, index) => {
            const count = current.levels[index] ?? 0;
            const enough = count >= REQUIRED_PER_LEVEL;
            return (
              <button
                key={name}
                type="button"
                aria-pressed={level === index + 1}
                onClick={() => setLevel(index + 1)}
                className={`rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${level === index + 1 ? "border-green-600 bg-green-50 text-green-800" : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"}`}
              >
                {name} <span className={enough ? "text-green-700" : "text-orange-600"}>{count}/{REQUIRED_PER_LEVEL}</span>
              </button>
            );
          })}
          <SearchBox value={query} onChange={setQuery} placeholder="Savol yoki javob" label="Savollarni qidiriş" className="ml-auto w-56" />
          <label className="flex items-center gap-2 text-sm text-gray-600">
            <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
            Arxivdagilarni ham körsatiş
          </label>
        </div>
      )}

      {current && <SizesEditor key={current.subject} subject={current.subject} sizes={current.sizes} onSaved={() => void loadSubjects()} />}

      {current && !current.ready && (
        <p className="mb-4 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-800">
          Bu fan böyiça test ötkazib bölmaydi: uç bosqiçning har birida kamida {REQUIRED_PER_LEVEL} ta faol savol kerak.
        </p>
      )}

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {loading && visible.length === 0 ? (
          <p className="p-8 text-center text-sm text-gray-500">Yuklanmoqda…</p>
        ) : visible.length === 0 ? (
          <EmptyState icon={<CircleHelp size={34} />} title={search ? "Heç narsa topilmadi" : "Savollar yöq"} text={search ? "Qidiruvni özgartirib köring." : "Bu daraja uçun savol qöşing yoki fayldan import qiling."} />
        ) : (
          <ul className="divide-y divide-gray-100">
            {visible.map((question, index) => (
              <li key={question.id} className={`flex items-start justify-between gap-4 px-5 py-4 ${question.isActive ? "" : "opacity-60"}`}>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900"><span className="mr-2 text-gray-400">{(list.page - 1) * list.pageSize + index + 1}.</span>{question.prompt}</p>
                  {question.options && question.options.length >= MIN_OPTIONS ? (
                    <ul className="mt-1.5 space-y-0.5 text-sm text-gray-600">
                      {question.options.map((option, i) => (
                        <li key={i} className={i === question.correctIndex ? "font-semibold text-green-700" : ""}>
                          {String.fromCharCode(65 + i)}. {option}{i === question.correctIndex && " ✓"}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-sm text-green-700">Töğri javob: {question.answer}</p>
                  )}
                  {question.topic && <p className="mt-1 text-xs text-gray-500">Mavzu: {question.topic}</p>}
                </div>
                <div className="flex flex-none items-center gap-2">
                  {!question.isActive && <Badge className="bg-gray-100 text-gray-600">Arxivda</Badge>}
                  <button type="button" onClick={() => setEditing(question)} aria-label="Tahrirlaş" className="rounded-lg border border-gray-200 bg-white p-2 text-gray-700 hover:bg-green-50"><Pencil size={14} /></button>
                  <button type="button" onClick={() => void toggleActive(question)} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50">{question.isActive ? "Arxivlaş" : "Faollaştiriş"}</button>
                  <button type="button" onClick={() => void removeQuestion(question)} aria-label="Öçiriş" className="rounded-lg border border-red-200 bg-white p-2 text-red-600 hover:bg-red-50"><Trash2 size={14} /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Pagination page={list.page} pageSize={list.pageSize} total={total} onPage={list.setPage} onPageSize={list.setPageSize} disabled={loading} />
      </div>

      {pasting && (
        <PasteDialog
          subject={subject}
          level={level}
          busy={importing}
          onClose={() => setPasting(false)}
          onImport={async (text) => {
            const result = await runImport(new File([text], "savollar.txt", { type: "text/plain" }));
            if (result && result.created > 0) setPasting(false);
          }}
        />
      )}

      {editing && (
        <QuestionDialog
          question={editing === "new" ? null : editing}
          subject={subject}
          level={level}
          subjectNames={subjects.map((s) => s.subject)}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); void refresh(); }}
        />
      )}
    </div>
  );
}

const OPTION_LABELS = ["A", "B", "C", "D", "E", "F", "G", "H"];
const MIN_OPTIONS = 2;
const MAX_OPTIONS = OPTION_LABELS.length;

function QuestionDialog({ question, subject, level, subjectNames, onClose, onSaved }: {
  question: ExamQuestion | null;
  subject: string;
  level: number;
  subjectNames: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [subjectValue, setSubjectValue] = useState(question?.subject ?? subject);
  const [levelValue, setLevelValue] = useState(question?.level ?? level);
  const [prompt, setPrompt] = useState(question?.prompt ?? "");
  const initialOptions = question?.options && question.options.length >= MIN_OPTIONS
    ? [...question.options]
    : question
      ? [question.answer, "", "", ""]
      : ["", "", "", ""];
  const [options, setOptions] = useState<string[]>(initialOptions);
  const [correctIndex, setCorrectIndex] = useState(question?.correctIndex ?? 0);
  // Mavzu endi so'ralmaydi; tahrirlanayotgan savolning eski mavzusi saqlanib qoladi.
  const topic = question?.topic ?? "";
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function setOption(index: number, value: string) {
    setOptions((current) => current.map((item, i) => (i === index ? value : item)));
  }

  function addOption() {
    setOptions((current) => (current.length < MAX_OPTIONS ? [...current, ""] : current));
  }

  /** Variantni olib tashlaydi; to'g'ri javob belgisi o'z variantida qoladi (o'chirilgan bo'lsa A ga qaytadi). */
  function removeOption(index: number) {
    if (options.length <= MIN_OPTIONS) return;
    setOptions((current) => current.filter((_, i) => i !== index));
    setCorrectIndex((current) => (current === index ? 0 : current > index ? current - 1 : current));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = options.map((item) => item.trim());
    if (trimmed.some((item) => !item)) {
      setError("Barça javob variantlarini töldiring yoki ortiqçasini olib taşlang.");
      return;
    }
    if (new Set(trimmed).size !== trimmed.length) {
      setError("Javob variantlari bir-biridan farq qilişi kerak.");
      return;
    }
    setSaving(true);
    setError("");
    const input = {
      subject: subjectValue.trim(),
      level: levelValue,
      prompt: prompt.trim(),
      options: trimmed,
      correctIndex,
      topic: topic.trim(),
    };
    try {
      if (question) await updateExamQuestion(question.id, input);
      else await createExamQuestion(input);
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Savolni saqlab bölmadi.");
      setSaving(false);
    }
  }

  return (
    <Dialog title={question ? "Savolni tahrirlaş" : "Yangi savol"} onClose={onClose} onSubmit={submit}>
      <ErrorNote message={error} />
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-semibold text-gray-700">Fan
          <select required value={subjectValue} onChange={(e) => setSubjectValue(e.target.value)} className={`mt-1.5 ${inputClass}`}>
            {subjectNames.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
        <label className="block text-sm font-semibold text-gray-700">Bosqiç
          <select value={levelValue} onChange={(e) => setLevelValue(Number(e.target.value))} className={`mt-1.5 ${inputClass}`}>
            {LEVEL_NAMES.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
          </select>
        </label>
      </div>
      <label className="block text-sm font-semibold text-gray-700">Savol
        <textarea required rows={3} minLength={3} maxLength={500} value={prompt} onChange={(e) => setPrompt(e.target.value)} className={`mt-1.5 ${inputClass}`} />
      </label>
      <fieldset>
        <legend className="text-sm font-semibold text-gray-700">Javob variantlari — töğrisini belgilang</legend>
        <div className="mt-1.5 space-y-2">
          {options.map((option, index) => (
            <div key={index} className="flex items-center gap-2">
              <input
                type="radio"
                name="correct-option"
                checked={correctIndex === index}
                onChange={() => setCorrectIndex(index)}
                aria-label={`${OPTION_LABELS[index]} töğri javob`}
                className="h-4 w-4 accent-green-600"
              />
              <span className="w-5 text-sm font-bold text-gray-500">{OPTION_LABELS[index]}</span>
              <input
                required
                maxLength={300}
                value={option}
                onChange={(e) => setOption(index, e.target.value)}
                placeholder={`Variant ${OPTION_LABELS[index]}`}
                className={`flex-1 ${inputClass}`}
              />
              {options.length > MIN_OPTIONS && (
                <button type="button" onClick={() => removeOption(index)} aria-label={`${OPTION_LABELS[index]} variantni olib taşlaş`} title="Variantni olib taşlaş"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-gray-400 transition hover:bg-red-50 hover:text-red-600">
                  <X size={16} />
                </button>
              )}
            </div>
          ))}
          {options.length < MAX_OPTIONS && (
            <button type="button" onClick={addOption} className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-green-700 transition hover:bg-green-50">
              <Plus size={16} /> Variant qöşiş
            </button>
          )}
        </div>
      </fieldset>
      <button type="submit" disabled={saving} className={`${primaryButton} w-full justify-center`}>{saving ? "Saqlanmoqda…" : "Saqlaş"}</button>
    </Dialog>
  );
}

function PasteDialog({ subject, level, busy, onClose, onImport }: {
  subject: string;
  level: number;
  busy: boolean;
  onClose: () => void;
  onImport: (text: string) => Promise<void>;
}) {
  const [text, setText] = useState("");
  return (
    <Dialog
      title="Matndan yuklaş"
      description={`${subject} · bosqiç sarlavhasi bölmasa, ${level}-bosqiçga qöşiladi.`}
      onClose={onClose}
      onSubmit={(event) => { event.preventDefault(); if (text.trim()) void onImport(text); }}
      wide
    >
      <textarea
        required
        rows={14}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={SAMPLE_TEXT}
        className={`${inputClass} font-mono text-[13px] leading-relaxed`}
      />
      <p className="text-xs leading-relaxed text-gray-500">
        Savol raqami bilan boşlanadi, variantlar A) B) C) D). Töğri variant oldiga * qöyiladi yoki savoldan keyin “Javob: B” yoziladi.
        “2-bosqich” sarlavhasi keyingi savollarni şu bosqiçga qöyadi.
      </p>
      <div className="flex gap-2">
        <button type="submit" disabled={busy || !text.trim()} className={`${primaryButton} flex-1 justify-center`}>{busy ? "Yuklanmoqda…" : "Yuklaş"}</button>
        <button type="button" onClick={downloadSample} className={secondaryButton}><Download size={16} /> Namuna</button>
      </div>
    </Dialog>
  );
}
