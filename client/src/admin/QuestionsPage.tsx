import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { CircleHelp, Pencil, Plus, RefreshCw, Trash2, Upload } from "lucide-react";
import {
  createExamQuestion,
  deleteExamQuestion,
  getExamQuestionsPage,
  getExamSubjects,
  importExamQuestions,
  updateExamQuestion,
  type ExamQuestion,
  type ExamSubject,
} from "../services/academicApi";
import { Pagination, SearchBox } from "./listControls";
import { useDebounced, usePagedList } from "./usePagedList";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, EmptyState, inputClass, primaryButton, secondaryButton } from "./ui";

const LEVEL_NAMES = ["1-daraja (oson)", "2-daraja (o‘rta)", "3-daraja (murakkab)", "4-daraja (oliy)"];
const REQUIRED_PER_LEVEL = 10; // server ham shuni talab qiladi

export default function QuestionsPage() {
  const [subjects, setSubjects] = useState<ExamSubject[]>([]);
  const [subject, setSubject] = useState<string>("");
  const [level, setLevel] = useState(1);
  const [actionError, setActionError] = useState("");
  const [editing, setEditing] = useState<ExamQuestion | "new" | null>(null);
  const [notice, setNotice] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [importing, setImporting] = useState(false);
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
      setActionError(cause instanceof Error ? cause.message : "Fanlarni yuklab bo‘lmadi.");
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
      setActionError(cause instanceof Error ? cause.message : "Savolni yangilab bo‘lmadi.");
    }
  }

  async function removeQuestion(question: ExamQuestion) {
    if (!window.confirm(`“${question.prompt.slice(0, 80)}” savolini o‘chirasizmi?`)) return;
    setActionError("");
    try {
      await deleteExamQuestion(question.id);
      await refresh();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Savolni o‘chirib bo‘lmadi.");
    }
  }

  async function onImportFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setImporting(true);
    setActionError("");
    setNotice("");
    try {
      const result = await importExamQuestions(file);
      setNotice(
        result.failed === 0
          ? `${result.created} ta savol import qilindi.`
          : `${result.created} ta saqlandi, ${result.failed} ta xato: ${result.errors.slice(0, 3).join("; ")}${result.errors.length > 3 ? "…" : ""}`,
      );
      await refresh();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Import xatosi.");
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="admin-page">
      <div className="admin-page-title">
        <span className="admin-page-icon"><CircleHelp size={24} /></span>
        <div>
          <h2>Test savollari</h2>
          <p>Daraja aniqlash testi savollari. Har fan uchun har darajada aynan {REQUIRED_PER_LEVEL} ta faol savol bo‘lishi shart.</p>
        </div>
        <div className="ml-auto flex gap-2">
          <input
            ref={fileInput}
            type="file"
            accept=".json,.csv,.txt"
            className="hidden"
            onChange={(e) => void onImportFile(e)}
          />
          <button type="button" disabled={importing} onClick={() => fileInput.current?.click()} className={secondaryButton}>
            <Upload size={16} /> {importing ? "Yuklanmoqda…" : "Fayldan yuklash"}
          </button>
          <button type="button" onClick={() => void refresh()} className={secondaryButton}><RefreshCw size={16} /> Yangilash</button>
          <button type="button" onClick={() => setEditing("new")} disabled={!subject} className={primaryButton}><Plus size={16} /> Yangi savol</button>
        </div>
      </div>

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
          <SearchBox value={query} onChange={setQuery} placeholder="Savol yoki javob" label="Savollarni qidirish" className="ml-auto w-56" />
          <label className="flex items-center gap-2 text-sm text-gray-600">
            <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
            Arxivdagilarni ham ko‘rsatish
          </label>
        </div>
      )}

      {current && !current.ready && (
        <p className="mb-4 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-800">
          Bu fan bo‘yicha test o‘tkazib bo‘lmaydi: to‘rt darajaning har birida ham kamida {REQUIRED_PER_LEVEL} ta faol savol kerak.
        </p>
      )}

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {loading && visible.length === 0 ? (
          <p className="p-8 text-center text-sm text-gray-500">Yuklanmoqda…</p>
        ) : visible.length === 0 ? (
          <EmptyState icon={<CircleHelp size={34} />} title={search ? "Hech narsa topilmadi" : "Savollar yo‘q"} text={search ? "Qidiruvni o‘zgartirib ko‘ring." : "Bu daraja uchun savol qo‘shing yoki fayldan import qiling."} />
        ) : (
          <ul className="divide-y divide-gray-100">
            {visible.map((question, index) => (
              <li key={question.id} className={`flex items-start justify-between gap-4 px-5 py-4 ${question.isActive ? "" : "opacity-60"}`}>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900"><span className="mr-2 text-gray-400">{(list.page - 1) * list.pageSize + index + 1}.</span>{question.prompt}</p>
                  {question.options?.length === 4 ? (
                    <ul className="mt-1.5 space-y-0.5 text-sm text-gray-600">
                      {question.options.map((option, i) => (
                        <li key={i} className={i === question.correctIndex ? "font-semibold text-green-700" : ""}>
                          {String.fromCharCode(65 + i)}. {option}{i === question.correctIndex && " ✓"}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-sm text-green-700">To‘g‘ri javob: {question.answer}</p>
                  )}
                  {question.topic && <p className="mt-1 text-xs text-gray-500">Mavzu: {question.topic}</p>}
                </div>
                <div className="flex flex-none items-center gap-2">
                  {!question.isActive && <Badge className="bg-gray-100 text-gray-600">Arxivda</Badge>}
                  <button type="button" onClick={() => setEditing(question)} aria-label="Tahrirlash" className="rounded-lg border border-gray-200 bg-white p-2 text-gray-700 hover:bg-green-50"><Pencil size={14} /></button>
                  <button type="button" onClick={() => void toggleActive(question)} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50">{question.isActive ? "Arxivlash" : "Faollashtirish"}</button>
                  <button type="button" onClick={() => void removeQuestion(question)} aria-label="O‘chirish" className="rounded-lg border border-red-200 bg-white p-2 text-red-600 hover:bg-red-50"><Trash2 size={14} /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Pagination page={list.page} pageSize={list.pageSize} total={total} onPage={list.setPage} onPageSize={list.setPageSize} disabled={loading} />
      </div>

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

const OPTION_LABELS = ["A", "B", "C", "D"];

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
  const initialOptions = question?.options?.length === 4
    ? [...question.options]
    : question
      ? [question.answer, "", "", ""]
      : ["", "", "", ""];
  const [options, setOptions] = useState<string[]>(initialOptions);
  const [correctIndex, setCorrectIndex] = useState(question?.correctIndex ?? 0);
  const [topic, setTopic] = useState(question?.topic ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function setOption(index: number, value: string) {
    setOptions((current) => current.map((item, i) => (i === index ? value : item)));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = options.map((item) => item.trim());
    if (trimmed.some((item) => !item)) {
      setError("4 ta javob variantining barchasini to‘ldiring.");
      return;
    }
    if (new Set(trimmed).size !== 4) {
      setError("Javob variantlari bir-biridan farq qilishi kerak.");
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
      setError(cause instanceof Error ? cause.message : "Savolni saqlab bo‘lmadi.");
      setSaving(false);
    }
  }

  return (
    <Dialog title={question ? "Savolni tahrirlash" : "Yangi savol"} onClose={onClose} onSubmit={submit}>
      <ErrorNote message={error} />
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-semibold text-gray-700">Fan
          <input required list="exam-subjects" minLength={2} maxLength={100} value={subjectValue} onChange={(e) => setSubjectValue(e.target.value)} className={`mt-1.5 ${inputClass}`} />
          <datalist id="exam-subjects">{subjectNames.map((name) => <option key={name} value={name} />)}</datalist>
        </label>
        <label className="block text-sm font-semibold text-gray-700">Daraja
          <select value={levelValue} onChange={(e) => setLevelValue(Number(e.target.value))} className={`mt-1.5 ${inputClass}`}>
            {LEVEL_NAMES.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
          </select>
        </label>
      </div>
      <label className="block text-sm font-semibold text-gray-700">Savol
        <textarea required rows={3} minLength={3} maxLength={500} value={prompt} onChange={(e) => setPrompt(e.target.value)} className={`mt-1.5 ${inputClass}`} />
      </label>
      <fieldset>
        <legend className="text-sm font-semibold text-gray-700">Javob variantlari — to‘g‘risini belgilang</legend>
        <div className="mt-1.5 space-y-2">
          {options.map((option, index) => (
            <div key={index} className="flex items-center gap-2">
              <input
                type="radio"
                name="correct-option"
                checked={correctIndex === index}
                onChange={() => setCorrectIndex(index)}
                aria-label={`${OPTION_LABELS[index]} to‘g‘ri javob`}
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
            </div>
          ))}
        </div>
      </fieldset>
      <label className="block text-sm font-semibold text-gray-700">Mavzu (ixtiyoriy)
        <input maxLength={120} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Masalan: Kasrlar" className={`mt-1.5 ${inputClass}`} />
        <span className="mt-1 block text-xs font-normal text-gray-500">O‘quvchi guruhga qo‘shilganda o‘qituvchiga qaysi mavzularda bilimi kamligi shu bo‘yicha yuboriladi.</span>
      </label>
      <button type="submit" disabled={saving} className={`${primaryButton} w-full justify-center`}>{saving ? "Saqlanmoqda…" : "Saqlash"}</button>
    </Dialog>
  );
}
