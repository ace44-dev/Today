import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Check, ClipboardCheck, Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { getAdminUser } from "../services/auth";
import {
  completeTaskStep,
  createTask,
  updateTask,
  deleteTask,
  getTaskAssignees,
  getTaskStats,
  type TaskStats,
  getTasks,
  type Task,
  type TaskAssignee,
  type TaskStatus,
} from "../services/tasksApi";
import { FilterSelect } from "./listControls";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, EmptyState, inputClass, PageHeader, primaryButton, secondaryButton } from "./ui";

const ROLE_LABELS: Record<string, string> = {
  superadmin: "Superadmin",
  manager: "Menejer",
  examiner: "Examiner",
  publisher: "Nashriyot",
  teacher: "O‘qituvchi",
  author: "Savol tuzuvchi",
  warehouse: "Ombor mudiri",
  branch: "Filial",
  yurist: "Yurist",
  accountant: "Buxgalter",
};

const STATUS_LABELS: Record<TaskStatus, string> = {
  pending: "Boshlanmagan",
  in_progress: "Jarayonda",
  completed: "Bajarilgan",
};

const STATUS_STYLES: Record<TaskStatus, string> = {
  pending: "bg-gray-100 text-gray-700",
  in_progress: "bg-amber-100 text-amber-800",
  completed: "bg-green-100 text-green-700",
};

const pad2 = (value: number) => String(value).padStart(2, "0");
/** KK.OO.YYYY SS:DD */
const formatDateTime = (iso: string) => {
  const date = new Date(iso);
  return `${pad2(date.getDate())}.${pad2(date.getMonth() + 1)}.${date.getFullYear()} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
};
/** YYYY-MM-DD (yoki ISO) -> KK.OO.YYYY */
const formatDay = (value: string) => {
  const [year, month, day] = value.slice(0, 10).split("-");
  return year && month && day ? `${day}.${month}.${year}` : value;
};

/** Bosqichlar zanjiri: bajarilgan — yashil belgi, navbatdagi — to'q ramka, qolganlari — kulrang. */
function Stepper({ task, canAct, onComplete, busy }: { task: Task; canAct: boolean; onComplete: (stepId: number) => void; busy: boolean }) {
  const nextId = task.steps.find((step) => !step.completedAt)?.id;
  return (
    <ol className="flex overflow-x-auto rounded-xl border border-gray-100 bg-gray-50 px-5 py-4">
      {task.steps.map((step, index) => {
        const done = Boolean(step.completedAt);
        const isNext = step.id === nextId;
        const last = index === task.steps.length - 1;
        const actionable = isNext && canAct;
        return (
          <li key={step.id} className={`flex min-w-[148px] flex-col ${last ? "" : "flex-1"}`}>
            <div className="flex items-center">
              <button
                type="button"
                disabled={!actionable || busy}
                onClick={() => onComplete(step.id)}
                aria-label={done ? `${step.title} — bajarilgan` : actionable ? `${step.title} — bajarildi deb belgilash` : step.title}
                title={actionable ? "Bajarildi deb belgilash" : step.title}
                className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-bold transition ${
                  done
                    ? "bg-green-500 text-white"
                    : isNext
                      ? "border-2 border-gray-900 bg-white text-gray-900"
                      : "border border-gray-200 bg-white text-gray-400"
                } ${actionable ? "ring-4 ring-green-500/25 hover:bg-green-50" : "cursor-default"}`}
              >
                {done ? <Check size={18} strokeWidth={3} /> : index + 1}
              </button>
              {!last && <span aria-hidden className={`mx-2 h-0.5 flex-1 rounded-full ${done ? "bg-green-500" : "bg-gray-200"}`} />}
            </div>
            <div className="mt-2 pr-3">
              <span className={`block text-sm font-semibold leading-5 ${done || isNext ? "text-gray-900" : "text-gray-500"}`}>{step.title}</span>
              {step.completedAt ? (
                <span className="mt-0.5 block text-xs text-gray-500">{formatDateTime(step.completedAt)}</span>
              ) : isNext ? (
                <span className="mt-0.5 block text-xs font-semibold text-green-700">Navbatdagi bosqich</span>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function TaskCard({ task, isAdmin, onChanged, onError, onEdit }: { task: Task; isAdmin: boolean; onChanged: () => void; onError: (message: string) => void; onEdit: () => void }) {
  const me = getAdminUser();
  const canEdit = isAdmin && (me?.role === "superadmin" || task.createdById === me?.id);
  const [busy, setBusy] = useState(false);
  const canAct = me?.id === task.assigneeId && task.status !== "completed";

  async function complete(stepId: number) {
    setBusy(true);
    try {
      await completeTaskStep(task.id, stepId);
      onChanged();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : "Bosqichni belgilab bo‘lmadi.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`«${task.title}» vazifasini o‘chirasizmi?`)) return;
    try {
      await deleteTask(task.id);
      onChanged();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : "O‘chirib bo‘lmadi.");
    }
  }

  return (
    <article className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-gray-900">{task.title}</h3>
          <p className="mt-1 text-sm text-gray-500">
            {task.assigneeName} · {ROLE_LABELS[task.assigneeRole] ?? task.assigneeRole}
            {task.createdByName && <> · Bergan: {task.createdByName}</>}
            {task.dueDate && <> · Muddat: <span className={task.overdue ? "font-semibold text-red-600" : ""}>{formatDay(task.dueDate)}</span></>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {task.overdue && <Badge className="bg-red-100 text-red-700">Muddati o‘tgan</Badge>}
          <Badge className={STATUS_STYLES[task.status]}>{STATUS_LABELS[task.status]} · {task.doneSteps}/{task.totalSteps}</Badge>
          {canEdit && (
            <button type="button" onClick={onEdit} aria-label="Vazifani tahrirlash" className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700">
              <Pencil size={17} />
            </button>
          )}
          {canEdit && (
            <button type="button" onClick={() => void remove()} aria-label="Vazifani o‘chirish" className="rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600">
              <Trash2 size={17} />
            </button>
          )}
        </div>
      </header>
      {task.description && <p className="mt-3 whitespace-pre-line text-sm text-gray-700">{task.description}</p>}
      <div className="mt-4">
        <div className="mb-3 h-2 overflow-hidden rounded-full bg-gray-100" role="progressbar" aria-valuenow={task.progress} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-green-500 transition-all" style={{ width: `${task.progress}%` }} />
        </div>
        <Stepper task={task} canAct={canAct} onComplete={(stepId) => void complete(stepId)} busy={busy} />
        {canAct && <p className="mt-2 text-xs text-gray-500">Bajargach, navbatdagi bosqich raqamini bosib belgilang.</p>}
      </div>
    </article>
  );
}

/** Yangi vazifa yoki (task berilsa) mavjudini tahrirlash: bajarilgan bosqichlar o'zgarmaydi, yangilari oxiriga qo'shiladi. */
function TaskDialog({ task, assignees, onClose, onSaved }: { task?: Task; assignees: TaskAssignee[]; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [assigneeId, setAssigneeId] = useState(task ? String(task.assigneeId) : "");
  const [dueDate, setDueDate] = useState(task?.dueDate ?? "");
  const [steps, setSteps] = useState<string[]>(task ? [] : ["", ""]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const setStep = (index: number, value: string) => setSteps((current) => current.map((item, i) => (i === index ? value : item)));

  async function submit(event: FormEvent) {
    event.preventDefault();
    const cleaned = steps.map((step) => step.trim()).filter(Boolean);
    if (!assigneeId) return setError("Xodimni tanlang.");
    if (!task && cleaned.length === 0) return setError("Kamida bitta bosqich yozing.");
    setSaving(true);
    setError("");
    try {
      if (task) {
        await updateTask(task.id, {
          title: title.trim(),
          description: description.trim(),
          assigneeId: Number(assigneeId),
          dueDate,
          addSteps: cleaned.map((item) => ({ title: item })),
        });
      } else {
        await createTask({
          title: title.trim(),
          description: description.trim() || undefined,
          assigneeId: Number(assigneeId),
          dueDate: dueDate || undefined,
          steps: cleaned.map((item) => ({ title: item })),
        });
      }
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Vazifani saqlab bo‘lmadi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog title={task ? "Vazifani tahrirlash" : "Yangi vazifa"} onClose={onClose} onSubmit={submit} wide>
      {error && <ErrorNote message={error} />}
      <label className="block text-sm font-semibold text-gray-700">
        Vazifa nomi
        <input className={`${inputClass} mt-1`} value={title} onChange={(event) => setTitle(event.target.value)} required minLength={2} maxLength={200} placeholder="Masalan: Yangi guruhlarni shakllantirish" />
      </label>
      <label className="block text-sm font-semibold text-gray-700">
        Izoh
        <textarea className={`${inputClass} mt-1`} rows={2} value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold text-gray-700">
          Kimga beriladi
          <select className={`${inputClass} mt-1`} value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)} required>
            <option value="">Xodimni tanlang</option>
            {assignees.map((person) => (
              <option key={person.id} value={person.id}>{person.fullName} — {ROLE_LABELS[person.role] ?? person.role}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold text-gray-700">
          Muddat
          <input type="date" className={`${inputClass} mt-1`} value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
        </label>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-gray-700">Bosqichlar (ketma-ket bajariladi)</legend>
        <ol className="space-y-2">
          {task?.steps.map((step) => (
            <li key={step.id} className="flex items-center gap-2">
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${step.completedAt ? "bg-[#ff3b47] text-white" : "bg-gray-100 text-gray-600"}`}>{step.position}</span>
              <span className="flex-1 rounded-xl bg-gray-50 px-3.5 py-2.5 text-sm text-gray-600">{step.title}{step.completedAt && " ✓"}</span>
            </li>
          ))}
          {steps.map((step, index) => (
            <li key={index} className="flex items-center gap-2">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-green-100 text-xs font-bold text-green-700">{(task?.steps.length ?? 0) + index + 1}</span>
              <input className={inputClass} value={step} onChange={(event) => setStep(index, event.target.value)} maxLength={200} placeholder={`${(task?.steps.length ?? 0) + index + 1}-bosqich`} aria-label={`${(task?.steps.length ?? 0) + index + 1}-bosqich`} />
              {(task || steps.length > 1) && (
                <button type="button" onClick={() => setSteps((current) => current.filter((_, i) => i !== index))} aria-label={`${index + 1}-bosqichni olib tashlash`} className="rounded-lg p-2 text-gray-400 hover:bg-gray-100">
                  <X size={16} />
                </button>
              )}
            </li>
          ))}
        </ol>
        {(task?.steps.length ?? 0) + steps.length < 30 && (
          <button type="button" onClick={() => setSteps((current) => [...current, ""])} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-green-700 hover:underline">
            <Plus size={15} /> Bosqich qo‘shish
          </button>
        )}
      </fieldset>
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" className={secondaryButton} onClick={onClose}>Bekor qilish</button>
        <button type="submit" className={primaryButton} disabled={saving}>{saving ? "Saqlanmoqda…" : task ? "Saqlash" : "Vazifani berish"}</button>
      </div>
    </Dialog>
  );
}

const formatHours = (hours: number | null) => {
  if (hours === null) return "—";
  return hours < 24 ? `${hours} soat` : `${Math.round((hours / 24) * 10) / 10} kun`;
};

/** Direktor uchun hisobot: umumiy raqamlar va xodimlar kesimida bajarilish. */
function TaskReport({ stats }: { stats: TaskStats }) {
  const { totals, byAssignee } = stats;
  const cards: Array<[string, number | string, string]> = [
    ["Jami vazifalar", totals.total, "text-gray-900"],
    ["Bajarilgan", `${totals.completed} (${totals.completionRate}%)`, "text-green-700"],
    ["Jarayonda", totals.inProgress, "text-amber-700"],
    ["Boshlanmagan", totals.pending, "text-gray-700"],
    ["Muddati o‘tgan", totals.overdue, totals.overdue ? "text-red-600" : "text-gray-700"],
  ];
  return (
    <section aria-label="Vazifalar hisoboti" className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <h3 className="text-base font-bold text-gray-900">Hisobot</h3>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {cards.map(([label, value, color]) => (
          <div key={label} className="rounded-xl bg-gray-50 p-3.5">
            <p className="text-xs font-semibold text-gray-500">{label}</p>
            <p className={`mt-1 text-xl font-bold ${color}`}>{value}</p>
          </div>
        ))}
      </div>
      {byAssignee.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-xs uppercase text-gray-500">
              <tr>
                <th className="py-2 pr-3">Xodim</th>
                <th className="px-3 py-2">Jami</th>
                <th className="px-3 py-2">Bajarilgan</th>
                <th className="px-3 py-2">Jarayonda</th>
                <th className="px-3 py-2">Boshlanmagan</th>
                <th className="px-3 py-2">Muddati o‘tgan</th>
                <th className="px-3 py-2">O‘rtacha muddat</th>
                <th className="py-2 pl-3">Bajarilish</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {byAssignee.map((row) => (
                <tr key={row.assigneeId}>
                  <td className="py-2.5 pr-3">
                    <strong className="block text-gray-900">{row.fullName}</strong>
                    <span className="text-xs text-gray-500">{ROLE_LABELS[row.role] ?? row.role}</span>
                  </td>
                  <td className="px-3 py-2.5">{row.total}</td>
                  <td className="px-3 py-2.5 text-green-700">{row.completed}</td>
                  <td className="px-3 py-2.5 text-amber-700">{row.inProgress}</td>
                  <td className="px-3 py-2.5">{row.pending}</td>
                  <td className={`px-3 py-2.5 ${row.overdue ? "font-semibold text-red-600" : ""}`}>{row.overdue}</td>
                  <td className="px-3 py-2.5">{formatHours(row.avgHours)}</td>
                  <td className="py-2.5 pl-3">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-24 overflow-hidden rounded-full bg-gray-100">
                        <div className="h-full rounded-full bg-green-500" style={{ width: `${row.completionRate}%` }} />
                      </div>
                      <span className="text-xs font-semibold text-gray-600">{row.completionRate}%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default function TasksPage() {
  const role = getAdminUser()?.role;
  const isSuperadmin = role === "superadmin";
  const isAdmin = isSuperadmin || role === "manager";
  const [tasks, setTasks] = useState<Task[]>([]);
  const [assignees, setAssignees] = useState<TaskAssignee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<Task | "new" | null>(null);
  const [status, setStatus] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [stats, setStats] = useState<TaskStats | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [list, report] = await Promise.all([
        getTasks({ status, assigneeId: assigneeId ? Number(assigneeId) : undefined }),
        isSuperadmin ? getTaskStats() : Promise.resolve(null),
      ]);
      setTasks(list);
      setStats(report);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Vazifalarni yuklab bo‘lmadi.");
    } finally {
      setLoading(false);
    }
  }, [status, assigneeId, isSuperadmin]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (isAdmin) getTaskAssignees().then(setAssignees).catch(() => undefined);
  }, [isAdmin]);

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<ClipboardCheck size={24} />}
        title="Vazifalar"
        description={isSuperadmin ? "Xodimlarga bosqichma-bosqich vazifa bering va bajarilishini kuzating." : isAdmin ? "Superadmin bergan vazifalarni bajaring, o‘qituvchilarga esa o‘zingiz vazifa bering." : "Sizga berilgan vazifalar. Bosqichlarni ketma-ket belgilab boring."}
        actions={
          <>
            <FilterSelect label="Holat" value={status} onChange={setStatus} options={(Object.keys(STATUS_LABELS) as TaskStatus[]).map((key) => ({ value: key, label: STATUS_LABELS[key] }))} />
            {isAdmin && (
              <FilterSelect label="Xodim" value={assigneeId} onChange={setAssigneeId} options={assignees.map((person) => ({ value: String(person.id), label: person.fullName }))} />
            )}
            <button type="button" className={secondaryButton} onClick={() => void load()} aria-label="Yangilash"><RefreshCw size={16} /></button>
            {isAdmin && <button type="button" className={primaryButton} onClick={() => setDialog("new")}><Plus size={17} /> Yangi vazifa</button>}
          </>
        }
      />

      {stats && stats.totals.total > 0 && <TaskReport stats={stats} />}

      {error && <ErrorNote message={error} />}
      {loading && tasks.length === 0 ? (
        <p className="p-10 text-center text-sm text-gray-500">Yuklanmoqda…</p>
      ) : tasks.length === 0 ? (
        <div className="rounded-2xl border border-gray-200 bg-white">
          <EmptyState icon={<ClipboardCheck size={40} />} title="Vazifalar yo‘q" text={isAdmin ? "«Yangi vazifa» tugmasi bilan birinchi vazifani bering." : "Hozircha sizga vazifa berilmagan."} />
        </div>
      ) : (
        <div className="space-y-4">
          {tasks.map((task) => (
            <TaskCard key={task.id} task={task} isAdmin={isAdmin} onChanged={() => void load()} onError={setError} onEdit={() => setDialog(task)} />
          ))}
        </div>
      )}

      {dialog && <TaskDialog task={dialog === "new" ? undefined : dialog} assignees={assignees} onClose={() => setDialog(null)} onSaved={() => { setDialog(null); void load(); }} />}
    </div>
  );
}
