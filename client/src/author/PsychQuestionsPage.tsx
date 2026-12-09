import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, ClipboardList, Flag, Pencil, Plus, Trash2 } from "lucide-react";
import {
  PSYCH_CATEGORY_LABEL,
  createPsychQuestion,
  deletePsychQuestion,
  getPsychQuestionsAdmin,
  movePsychQuestion,
  updatePsychQuestion,
  type PsychCategory,
  type PsychOption,
  type PsychQuestionAdmin,
} from "../services/academicApi";
import { ErrorNote } from "../admin/studentUi";
import { Badge, Dialog, EmptyState, PageHeader, inputClass, primaryButton, secondaryButton } from "../admin/ui";

const CATEGORIES = Object.keys(PSYCH_CATEGORY_LABEL) as PsychCategory[];

export default function PsychQuestionsPage() {
  const [items, setItems] = useState<PsychQuestionAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<PsychQuestionAdmin | "new" | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await getPsychQuestionsAdmin());
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Savollarni yuklab bo‘lmadi.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<unknown>, fallback: string) {
    setError("");
    try {
      await action();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : fallback);
    }
  }

  const activeCount = items.filter((item) => item.isActive).length;

  return (
    <div className="admin-page">
      <PageHeader
        icon={<ClipboardList size={24} />}
        title="Psixologik so‘rovnoma savollari"
        description={`Daraja testidan keyin o‘quvchiga ko‘rsatiladi (hozir ${activeCount} ta faol). “Diqqat” belgisi — xodimga ko‘rinadigan, o‘quvchiga ko‘rinmaydigan belgi; tashxis emas.`}
        actions={<button type="button" className={primaryButton} onClick={() => setEditing("new")}><Plus size={16} /> Yangi savol</button>}
      />
      <ErrorNote message={error} />
      {loading ? (
        <p className="text-sm text-gray-500">Yuklanmoqda…</p>
      ) : items.length === 0 ? (
        <EmptyState icon={<ClipboardList size={28} />} title="Savol yo‘q" text="Birinchi savolni qo‘shing." />
      ) : (
        CATEGORIES.map((category) => {
          const group = items.filter((item) => item.category === category);
          if (group.length === 0) return null;
          return (
            <section key={category} className="mb-6">
              <h2 className="mb-2 text-sm font-bold text-gray-700">{PSYCH_CATEGORY_LABEL[category]}</h2>
              <ul className="space-y-2">
                {group.map((item) => {
                  const index = items.indexOf(item);
                  return (
                    <li key={item.id} className={`rounded-xl border border-gray-200 bg-white p-4 ${item.isActive ? "" : "opacity-60"}`}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-gray-900">{item.prompt}</p>
                          <ul className="mt-2 space-y-1 text-sm text-gray-600">
                            {item.options.map((option) => (
                              <li key={option.text} className="flex items-center gap-2">
                                <span>• {option.text}</span>
                                {option.flag && <Badge className="bg-amber-100 text-amber-800"><Flag size={11} /> Diqqat</Badge>}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {!item.isActive && <Badge className="bg-gray-100 text-gray-600">O‘chirilgan</Badge>}
                          <button type="button" aria-label="Yuqoriga" disabled={index === 0} className={secondaryButton} onClick={() => void run(() => movePsychQuestion(item.id, "up"), "Ko‘chirib bo‘lmadi.")}><ArrowUp size={15} /></button>
                          <button type="button" aria-label="Pastga" disabled={index === items.length - 1} className={secondaryButton} onClick={() => void run(() => movePsychQuestion(item.id, "down"), "Ko‘chirib bo‘lmadi.")}><ArrowDown size={15} /></button>
                          <button type="button" className={secondaryButton} onClick={() => void run(() => updatePsychQuestion(item.id, { isActive: !item.isActive }), "Yangilab bo‘lmadi.")}>{item.isActive ? "O‘chirish" : "Yoqish"}</button>
                          <button type="button" aria-label="Tahrirlash" className={secondaryButton} onClick={() => setEditing(item)}><Pencil size={15} /></button>
                          <button
                            type="button"
                            aria-label="O‘chirib tashlash"
                            className={secondaryButton}
                            onClick={() => {
                              if (window.confirm(`“${item.prompt.slice(0, 80)}” savolini butunlay o‘chirasizmi? Oldingi javoblar saqlanib qoladi.`)) void run(() => deletePsychQuestion(item.id), "O‘chirib bo‘lmadi.");
                            }}
                          ><Trash2 size={15} /></button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })
      )}
      {editing && (
        <QuestionDialog
          question={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void load();
          }}
        />
      )}
    </div>
  );
}

function QuestionDialog({ question, onClose, onSaved }: { question: PsychQuestionAdmin | null; onClose: () => void; onSaved: () => void }) {
  const [category, setCategory] = useState<PsychCategory>(question?.category ?? "family");
  const [prompt, setPrompt] = useState(question?.prompt ?? "");
  const [options, setOptions] = useState<PsychOption[]>(question?.options ?? [{ text: "" }, { text: "" }, { text: "" }]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const setOption = (index: number, patch: Partial<PsychOption>) =>
    setOptions((current) => current.map((option, i) => (i === index ? { ...option, ...patch } : option)));

  async function submit(event: FormEvent) {
    event.preventDefault();
    const cleaned = options.map((option) => ({ text: option.text.trim(), ...(option.flag ? { flag: true } : {}) })).filter((option) => option.text);
    if (!prompt.trim()) return setError("Savol matnini kiriting.");
    if (cleaned.length < 2) return setError("Kamida 2 ta javob varianti kerak.");
    if (new Set(cleaned.map((option) => option.text)).size !== cleaned.length) return setError("Variantlar bir xil bo‘lmasin.");
    setSaving(true);
    setError("");
    try {
      const input = { category, prompt: prompt.trim(), options: cleaned };
      if (question) await updatePsychQuestion(question.id, input);
      else await createPsychQuestion(input);
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Saqlab bo‘lmadi.");
      setSaving(false);
    }
  }

  return (
    <Dialog title={question ? "Savolni tahrirlash" : "Yangi savol"} onClose={onClose} onSubmit={(event) => void submit(event)} wide>
      <ErrorNote message={error} />
      <label className="block text-sm font-semibold text-gray-700">
        Bo‘lim
        <select className={`${inputClass} mt-1`} value={category} onChange={(event) => setCategory(event.target.value as PsychCategory)}>
          {CATEGORIES.map((item) => <option key={item} value={item}>{PSYCH_CATEGORY_LABEL[item]}</option>)}
        </select>
      </label>
      <label className="block text-sm font-semibold text-gray-700">
        Savol
        <textarea className={`${inputClass} mt-1 h-20 py-2`} maxLength={300} value={prompt} onChange={(event) => setPrompt(event.target.value)} />
      </label>
      <div>
        <p className="mb-1 text-sm font-semibold text-gray-700">Javob variantlari (2–6 ta)</p>
        <div className="space-y-2">
          {options.map((option, index) => (
            <div key={index} className="flex items-center gap-2">
              <input className={inputClass} maxLength={200} placeholder={`Variant ${index + 1}`} value={option.text} onChange={(event) => setOption(index, { text: event.target.value })} />
              <label className="flex shrink-0 items-center gap-1 text-xs font-semibold text-amber-700" title="Shu javob tanlansa, xodimga ‘diqqat’ belgisi chiqadi">
                <input type="checkbox" checked={option.flag === true} onChange={(event) => setOption(index, { flag: event.target.checked })} /> Diqqat
              </label>
              <button type="button" aria-label="Variantni olib tashlash" disabled={options.length <= 2} className={secondaryButton} onClick={() => setOptions((current) => current.filter((_, i) => i !== index))}><Trash2 size={15} /></button>
            </div>
          ))}
        </div>
        {options.length < 6 && (
          <button type="button" className={`${secondaryButton} mt-2`} onClick={() => setOptions((current) => [...current, { text: "" }])}><Plus size={15} /> Variant qo‘shish</button>
        )}
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" className={secondaryButton} onClick={onClose}>Bekor qilish</button>
        <button type="submit" className={primaryButton} disabled={saving}>{saving ? "Saqlanmoqda…" : "Saqlash"}</button>
      </div>
    </Dialog>
  );
}
