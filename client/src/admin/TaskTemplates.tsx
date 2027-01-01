import { useMemo, useState, type FormEvent } from "react";
import { CalendarClock, ClipboardList, Paperclip, Pencil, Plus, Search, Send, Trash2, X } from "lucide-react";

import { getAdminUser } from "../services/auth";
import { createTaskTemplate, deleteTaskTemplate, updateTaskTemplate, type TaskFile, type TaskTemplate } from "../services/tasksApi";
import MoneyInput from "../components/MoneyInput";
import { TaskImagePicker } from "../components/TaskImages";
import { StepFilesPicker } from "../components/TaskFiles";
import { ErrorNote } from "./studentUi";
import { Dialog, EmptyState, inputClass, money, primaryButton, secondaryButton } from "./ui";
import { hasText } from "../lib/alphabetFold";

type StepDraft = { title: string; files: TaskFile[] };

const fileCount = (template: TaskTemplate) => template.steps.reduce((sum, step) => sum + step.files.length, 0) + template.images.length;

/** Tayyor vazifani tahrirlash yoki yangisini qo'shish. */
function TemplateForm({ template, onClose, onSaved }: { template?: TaskTemplate; onClose: () => void; onSaved: (saved: TaskTemplate) => void }) {
  const isSuper = getAdminUser()?.role === "superadmin";
  const [title, setTitle] = useState(template?.title ?? "");
  const [description, setDescription] = useState(template?.description ?? "");
  const [images, setImages] = useState<string[]>(template?.images ?? []);
  const [dueDays, setDueDays] = useState(template?.dueDays != null ? String(template.dueDays) : "");
  const [kpi, setKpi] = useState(template && template.kpiAmount > 0 ? String(template.kpiAmount) : "");
  const [steps, setSteps] = useState<StepDraft[]>(template?.steps.map((step) => ({ title: step.title, files: [...step.files] })) ?? [{ title: "", files: [] }, { title: "", files: [] }]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const setStep = (index: number, patch: Partial<StepDraft>) => setSteps((current) => current.map((item, i) => (i === index ? { ...item, ...patch } : item)));

  async function submit(event: FormEvent) {
    event.preventDefault();
    const cleaned = steps.map((step) => ({ title: step.title.trim(), files: step.files })).filter((step) => step.title);
    if (steps.some((step) => !step.title.trim() && step.files.length)) return setError("Fayl biriktirilgan bosqiçga nom yozing.");
    if (!cleaned.length) return setError("Kamida bitta bosqiç yozing.");
    const days = dueDays.trim() === "" ? null : Number(dueDays);
    if (days !== null && (!Number.isInteger(days) || days < 0 || days > 365)) return setError("Muddat 0 dan 365 kungaça butun son bölsin.");
    setSaving(true);
    setError("");
    try {
      const input = {
        title: title.trim(), description: description.trim(), images, steps: cleaned, dueDays: days,
        ...(isSuper ? { kpiAmount: Number(kpi) || 0 } : {}),
      };
      onSaved(template ? await updateTaskTemplate(template.id, input) : await createTaskTemplate(input));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Tayyor vazifani saqlab bölmadi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog title={template ? "Tayyor vazifani tahrirlaş" : "Yangi tayyor vazifa"} description="Bir marta kiritasiz, keyin kerak payti bir bosişda xodimga berasiz." onClose={onClose} onSubmit={submit} wide>
      {error && <ErrorNote message={error} />}
      <label className="block text-sm font-semibold text-gray-700">
        Vazifa nomi
        <input className={`${inputClass} mt-1`} value={title} onChange={(event) => setTitle(event.target.value)} required minLength={2} maxLength={200} placeholder="Masalan: Oylik hisobotni topşiriş" />
      </label>
      <label className="block text-sm font-semibold text-gray-700">
        Izoh
        <textarea className={`${inputClass} mt-1`} rows={2} value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} />
      </label>
      <TaskImagePicker value={images} onChange={setImages} />
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold text-gray-700">
          Muddat (kun)
          <input className={`${inputClass} mt-1`} type="number" inputMode="numeric" min={0} max={365} value={dueDays} onChange={(event) => setDueDays(event.target.value)} placeholder="Muddatsiz" />
          <span className="mt-1 block text-xs font-normal text-gray-500">Berilgan kundan necha kun içida bajarilsin. 0 — şu kunning özida.</span>
        </label>
        {isSuper && (
          <label className="block text-sm font-semibold text-gray-700">
            Bajarilsa KPI (söm)
            <MoneyInput min={0} value={kpi} onChange={(event) => setKpi(event.target.value)} className={`${inputClass} mt-1`} placeholder="KPI berilmaydi" />
          </label>
        )}
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-gray-700">Bosqiçlar (ketma-ket bajariladi)</legend>
        <ol className="space-y-2">
          {steps.map((step, index) => (
            <li key={index} className="flex items-start gap-2">
              <span className="mt-1.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-green-100 text-xs font-bold text-green-700">{index + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <input className={inputClass} value={step.title} onChange={(event) => setStep(index, { title: event.target.value })} maxLength={200} placeholder={`${index + 1}-bosqiç`} aria-label={`${index + 1}-bosqiç nomi`} />
                  {steps.length > 1 && (
                    <button type="button" onClick={() => setSteps((current) => current.filter((_, i) => i !== index))} aria-label={`${index + 1}-bosqiçni olib taşlaş`} className="rounded-lg p-2 text-gray-400 hover:bg-gray-100">
                      <X size={16} />
                    </button>
                  )}
                </div>
                <StepFilesPicker label={`${index + 1}-bosqiç`} value={step.files} onChange={(files) => setStep(index, { files })} />
              </div>
            </li>
          ))}
        </ol>
        {steps.length < 30 && (
          <button type="button" onClick={() => setSteps((current) => [...current, { title: "", files: [] }])} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-green-700 hover:underline">
            <Plus size={15} /> Bosqiç qöşiş
          </button>
        )}
      </fieldset>
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" className={secondaryButton} onClick={onClose}>Bekor qiliş</button>
        <button type="submit" className={primaryButton} disabled={saving}>{saving ? "Saqlanmoqda…" : "Saqlaş"}</button>
      </div>
    </Dialog>
  );
}

/** Tayyor vazifalar ro'yxati: berish, tahrirlash, o'chirish va yangisini qo'shish. */
export function TaskTemplatesDialog({ templates, onClose, onUse, onChanged }: {
  templates: TaskTemplate[];
  onClose: () => void;
  onUse: (template: TaskTemplate) => void;
  onChanged: (next: TaskTemplate[]) => void;
}) {
  const me = getAdminUser();
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<TaskTemplate | "new" | null>(null);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const canEdit = (template: TaskTemplate) => me?.role === "superadmin" || template.createdById === me?.id;

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return term ? templates.filter((template) => hasText(`${template.title} ${template.description} ${template.steps.map((step) => step.title).join(" ")}`, term)) : templates;
  }, [templates, query]);

  async function remove(id: number) {
    setError("");
    try {
      await deleteTaskTemplate(id);
      onChanged(templates.filter((template) => template.id !== id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Öçirib bölmadi.");
    } finally {
      setConfirmId(null);
    }
  }

  if (editing) {
    return (
      <TemplateForm
        template={editing === "new" ? undefined : editing}
        onClose={() => setEditing(null)}
        onSaved={(saved) => {
          const exists = templates.some((template) => template.id === saved.id);
          const next = exists ? templates.map((template) => (template.id === saved.id ? saved : template)) : [...templates, saved];
          onChanged(next.sort((a, b) => a.title.localeCompare(b.title)));
          setEditing(null);
        }}
      />
    );
  }

  return (
    <Dialog title="Tayyor vazifalar" description={`${templates.length} ta. Keragini tanlab "Beriş"ni bosing: faqat xodimni tanlaysiz.`} onClose={onClose} wide>
      {error && <ErrorNote message={error} />}
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input className={`${inputClass} pl-9`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tayyor vazifani qidiriş" aria-label="Tayyor vazifani qidiriş" />
        </label>
        <button type="button" className={primaryButton} onClick={() => setEditing("new")}><Plus size={16} /> Yangi tayyor vazifa</button>
      </div>
      {visible.length === 0 ? (
        <EmptyState
          icon={<ClipboardList size={34} />}
          title={templates.length ? "Topilmadi" : "Hali tayyor vazifa yöq"}
          text={templates.length ? "Boşqa söz bilan qidirib köring." : "Tez-tez beriladigan vazifalarni bir marta kiritib qöying: keyin har safar qayta yozmaysiz."}
        />
      ) : (
        <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200">
          {visible.map((template) => (
            <li key={template.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-gray-900">{template.title}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
                  <span>{template.steps.length} ta bosqiç</span>
                  {fileCount(template) > 0 && <span className="inline-flex items-center gap-1"><Paperclip size={12} />{fileCount(template)} ta fayl</span>}
                  {template.dueDays != null && <span className="inline-flex items-center gap-1"><CalendarClock size={12} />{template.dueDays === 0 ? "Şu kunning özida" : `${template.dueDays} kun içida`}</span>}
                  {template.kpiAmount > 0 && <span className="font-semibold text-green-700">KPI {money(template.kpiAmount)}</span>}
                  {template.createdByName && <span>Tuzgan: {template.createdByName}</span>}
                </p>
              </div>
              {confirmId === template.id ? (
                <span className="flex items-center gap-2 text-sm">
                  <span className="text-gray-700">Öçirilsinmi?</span>
                  <button type="button" className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-700" onClick={() => void remove(template.id)}>Ha, öçiriş</button>
                  <button type="button" className={secondaryButton} onClick={() => setConfirmId(null)}>Yöq</button>
                </span>
              ) : (
                <span className="flex items-center gap-1">
                  {canEdit(template) && (
                    <>
                      <button type="button" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100" onClick={() => setEditing(template)} aria-label={`«${template.title}»ni tahrirlaş`} title="Tahrirlaş"><Pencil size={16} /></button>
                      <button type="button" className="rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-red-600" onClick={() => setConfirmId(template.id)} aria-label={`«${template.title}»ni öçiriş`} title="Öçiriş"><Trash2 size={16} /></button>
                    </>
                  )}
                  <button type="button" className={primaryButton} onClick={() => onUse(template)}><Send size={15} /> Beriş</button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
