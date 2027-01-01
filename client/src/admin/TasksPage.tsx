import { Fragment, useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { CalendarClock, Check, ChevronRight, ClipboardCheck, ClipboardList, Pencil, Plus, RefreshCw, Search, Trash2, X } from "lucide-react";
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
  type TaskFile,
  type TaskTemplate,
  createTaskTemplate,
  getTaskTemplates,
} from "../services/tasksApi";
import { TaskTemplatesDialog } from "./TaskTemplates";
import AssigneePicker from "./AssigneePicker";
import { FilterSelect } from "./listControls";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, Drawer, EmptyState, inputClass, money, PageHeader, primaryButton, secondaryButton } from "./ui";
import MoneyInput from "../components/MoneyInput";
import { TaskImageGallery, TaskImagePicker } from "../components/TaskImages";
import { StepFiles, StepFilesPicker } from "../components/TaskFiles";
import DayInput from "../components/DayInput";
import { hasText } from "../lib/alphabetFold";

const ROLE_LABELS: Record<string, string> = {
  superadmin: "Yoshulli",
  manager: "Menejer",
  examiner: "Imtihonçi",
  publisher: "Naşriyot",
  teacher: "Öqituvçi",
  author: "Savol tuzuvçi",
  warehouse: "Ombor mudiri",
  branch: "Filial",
  yurist: "Yurist",
  accountant: "Moliyaçi",
  hr: "HR",
  support_teacher: "Support öqituvçi",
  head_manager: "Bosh menejer",
  chief_accountant: "Bosh moliyaçi",
  head_teacher: "Bosh öqituvçi",
};

const STATUS_LABELS: Record<TaskStatus, string> = {
  pending: "Boşlanmagan",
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

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");

/** Kunlar farqi (mahalliy sana bo'yicha): manfiy — muddat o'tgan. */
function daysUntil(due: string): number {
  const [year, month, day] = due.slice(0, 10).split("-").map(Number);
  const today = new Date();
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((Date.UTC(year, month - 1, day) - start) / 86_400_000);
}

/** Muddat yozuvi va rangi: tugaganlar uchun oddiy sana, qolganlarga nisbatan "3 kun qoldi / 2 kun kechikdi". */
function dueInfo(task: Task): { label: string; tone: string } | null {
  if (!task.dueDate) return null;
  if (task.status === "completed") return { label: formatDay(task.dueDate), tone: "bg-gray-100 text-gray-600" };
  const diff = daysUntil(task.dueDate);
  if (diff < 0) return { label: `${-diff} kun keçikdi`, tone: "bg-red-50 text-red-700" };
  if (diff === 0) return { label: "Bugun", tone: "bg-amber-50 text-amber-800" };
  if (diff <= 3) return { label: `${diff} kun qoldi`, tone: "bg-amber-50 text-amber-800" };
  return { label: `${diff} kun qoldi`, tone: "bg-gray-100 text-gray-600" };
}

/**
 * Vazifa bosqichlari zanjiri: bajarilgan — yashil, navbatdagi — to'q ramka (kechikkanda qizil), qolganlari — kulrang.
 * `labels` bilan (4 tagacha bosqich) har nuqta ostida bosqich nomi chiqadi; 12 tadan ko'p bosqichda ingichka bo'laklar chiziladi.
 */
function StepPipeline({ task, className = "w-44", labels = false }: { task: Task; className?: string; labels?: boolean }) {
  const nextId = task.steps.find((step) => !step.completedAt)?.id;
  const total = task.steps.length;
  if (total === 0) return null;
  const ariaLabel = `${task.doneSteps} / ${task.totalSteps} bosqiç bajarilgan`;
  if (total > 12) {
    return (
      <span className={`flex gap-0.5 ${className}`} role="img" aria-label={ariaLabel}>
        {task.steps.map((step) => (
          <i key={step.id} className={`h-2 min-w-0 flex-1 rounded-full ${step.completedAt ? "bg-green-500" : step.id === nextId ? (task.overdue ? "bg-red-400" : "bg-gray-900") : "bg-gray-200"}`} />
        ))}
      </span>
    );
  }
  const showLabels = labels && total <= 4;
  return (
    <span className={`flex ${showLabels ? "items-start" : "items-center"} ${className}`} role="img" aria-label={ariaLabel}>
      {task.steps.map((step, index) => {
        const done = Boolean(step.completedAt);
        const isNext = step.id === nextId;
        const last = index === total - 1;
        const node = (
          <span
            title={step.title}
            className={`grid h-4 w-4 shrink-0 place-items-center rounded-full ${done ? "bg-green-500 text-white" : isNext ? `border-2 bg-white ${task.overdue ? "border-red-500" : "border-gray-900"}` : "border-2 border-gray-200 bg-white"}`}
          >
            {done && <Check size={10} strokeWidth={4} />}
          </span>
        );
        const line = !last && <span className={`mx-1 h-[3px] min-w-[6px] flex-1 rounded-full ${done ? "bg-green-500" : "bg-gray-200"}`} />;
        if (!showLabels) {
          return (
            <Fragment key={step.id}>
              {node}
              {!last && <span className={`mx-0.5 h-[3px] min-w-[6px] flex-1 rounded-full ${done ? "bg-green-500" : "bg-gray-200"}`} />}
            </Fragment>
          );
        }
        return (
          <span key={step.id} className={`min-w-0 ${last ? "max-w-[8rem] shrink-0" : "flex-1"}`}>
            <span className="flex items-center">{node}{line}</span>
            <span className={`mt-1 block truncate pr-2 text-[11px] leading-4 ${done || isNext ? "font-semibold text-gray-700" : "text-gray-400"}`} title={step.title}>{step.title}</span>
          </span>
        );
      })}
    </span>
  );
}

const pipelineWidth = (steps: number) => (steps <= 1 ? "w-36" : steps === 2 ? "w-56" : steps === 3 ? "w-72" : steps === 4 ? "w-80" : "w-40");

function Avatar({ name, size = "h-10 w-10" }: { name: string; size?: string }) {
  return <span className={`grid ${size} shrink-0 place-items-center rounded-full bg-gray-100 text-sm font-bold text-gray-700`} aria-hidden>{initials(name)}</span>;
}

/** Ro'yxatdagi ixcham qator: bosilsa o'ngdan tafsilot paneli ochiladi. */
function TaskRow({ task, active, onOpen }: { task: Task; active: boolean; onOpen: () => void }) {
  const due = dueInfo(task);
  const next = task.steps.find((step) => !step.completedAt);
  return (
    <article style={active ? { boxShadow: "0 0 0 2px #111a2e" } : undefined} className={`overflow-hidden rounded-2xl border bg-white shadow-sm transition ${active ? "border-gray-900" : task.overdue ? "border-red-200" : "border-gray-200"} ${task.status === "completed" ? "opacity-90" : ""}`}>
      <button type="button" aria-haspopup="dialog" onClick={onOpen} className="flex w-full flex-wrap items-center gap-x-4 gap-y-3 px-5 py-3.5 text-left transition hover:bg-gray-50/70">
        <Avatar name={task.assigneeName} />
        <span className="min-w-0 flex-1 basis-56">
          <span className="block truncate text-[15px] font-bold text-gray-900">{task.title}</span>
          <span className="mt-0.5 block truncate text-sm text-gray-500">
            {task.assigneeName} · {ROLE_LABELS[task.assigneeRole] ?? task.assigneeRole}
            {next && task.status !== "completed" && task.steps.length > 4 && <> · Navbatda: {next.title}</>}
          </span>
        </span>
        <span className="flex shrink-0 flex-wrap items-center gap-3">
          {task.kpiAmount > 0 && <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${task.kpiAwarded ? "bg-green-100 text-green-700" : "bg-amber-50 text-amber-800"}`} title="Bajarilsa xodimga yoziladigan KPI">KPI {money(task.kpiAmount)}</span>}
          {due && <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${due.tone}`}>{due.label}</span>}
          <span className="flex items-center gap-2">
            <StepPipeline task={task} className={pipelineWidth(task.steps.length)} labels />
            <span className="w-9 text-xs font-semibold tabular-nums text-gray-600">{task.doneSteps}/{task.totalSteps}</span>
          </span>
          <Badge className={`${STATUS_STYLES[task.status]} w-28 justify-center`}>{STATUS_LABELS[task.status]}</Badge>
          <ChevronRight size={18} className="text-gray-400" aria-hidden />
        </span>
      </button>
    </article>
  );
}

/** Vertikal bosqichlar ro'yxati: bajarilgan — yashil belgi, navbatdagi — to'q ramka (xodimning o'zi bosib belgilaydi). */
function StepList({ task, canAct, busy, onComplete }: { task: Task; canAct: boolean; busy: boolean; onComplete: (stepId: number) => void }) {
  const nextId = task.steps.find((step) => !step.completedAt)?.id;
  return (
    <ol>
      {task.steps.map((step, index) => {
        const done = Boolean(step.completedAt);
        const isNext = step.id === nextId;
        const last = index === task.steps.length - 1;
        const actionable = isNext && canAct;
        return (
          <li key={step.id} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span
                className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${
                  done ? "bg-green-500 text-white" : isNext ? "border-2 border-gray-900 bg-white text-gray-900" : "border border-gray-200 bg-white text-gray-400"
                }`}
                aria-hidden
              >
                {done ? <Check size={16} strokeWidth={3} /> : index + 1}
              </span>
              {!last && <span aria-hidden className={`my-1 min-h-[16px] w-0.5 flex-1 rounded-full ${done ? "bg-green-500" : "bg-gray-200"}`} />}
            </div>
            <div className={`min-w-0 flex-1 ${last ? "" : "pb-4"}`}>
              <span className={`block text-sm font-semibold leading-8 ${done || isNext ? "text-gray-900" : "text-gray-500"}`}>
                {step.title}
                <span className="sr-only">{done ? " — bajarilgan" : isNext ? " — navbatdagi bosqiç" : ""}</span>
              </span>
              {step.completedAt ? (
                <span className="-mt-1 block text-xs text-gray-500">{formatDateTime(step.completedAt)}</span>
              ) : isNext ? (
                <span className="-mt-1 block text-xs font-semibold text-green-700">Navbatdagi bosqiç</span>
              ) : null}
              <StepFiles files={step.files} />
              {actionable && (
                <button type="button" disabled={busy} onClick={() => onComplete(step.id)} className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-green-600 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-green-700 disabled:opacity-60">
                  <Check size={15} strokeWidth={3} /> Bajarildi deb belgilaş
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Property({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[116px_1fr] items-center gap-3 py-2.5 text-sm">
      <dt className="text-gray-500">{label}</dt>
      <dd className="min-w-0 font-medium text-gray-900">{children}</dd>
    </div>
  );
}

/** Vazifa tafsiloti (o'ngdan panel): xossalar, tavsif va bosqichlar. */
function TaskDrawer({ task, isAdmin, onClose, onChanged, onError, onEdit }: { task: Task; isAdmin: boolean; onClose: () => void; onChanged: () => void; onError: (message: string) => void; onEdit: () => void }) {
  const me = getAdminUser();
  const canEdit = isAdmin && (me?.role === "superadmin" || task.createdById === me?.id);
  const canAct = me?.id === task.assigneeId && task.status !== "completed";
  const [busy, setBusy] = useState(false);
  const due = dueInfo(task);

  async function complete(stepId: number) {
    setBusy(true);
    try {
      await completeTaskStep(task.id, stepId);
      onChanged();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : "Bosqiçni belgilab bölmadi.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`«${task.title}» vazifasini öçirasizmi?`)) return;
    try {
      await deleteTask(task.id);
      onClose();
      onChanged();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : "Öçirib bölmadi.");
    }
  }

  return (
    <Drawer
      title={task.title}
      onClose={onClose}
      actions={canEdit && (
        <>
          <button type="button" onClick={onEdit} aria-label="Vazifani tahrirlaş" className="grid h-9 w-9 place-items-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-800"><Pencil size={17} /></button>
          <button type="button" onClick={() => void remove()} aria-label="Vazifani öçiriş" className="grid h-9 w-9 place-items-center rounded-lg text-gray-500 hover:bg-red-50 hover:text-red-600"><Trash2 size={17} /></button>
        </>
      )}
    >
      <dl className="divide-y divide-gray-50 px-6">
        <Property label="Holat">
          <span className="flex flex-wrap items-center gap-2">
            <Badge className={STATUS_STYLES[task.status]}>{STATUS_LABELS[task.status]}</Badge>
            {task.overdue && <Badge className="bg-red-100 text-red-700">Muddati ötgan</Badge>}
          </span>
        </Property>
        <Property label="Xodim">
          <span className="flex items-center gap-2.5">
            <Avatar name={task.assigneeName} size="h-8 w-8" />
            <span className="min-w-0">
              <span className="block truncate">{task.assigneeName}</span>
              <span className="block text-xs font-normal text-gray-500">{ROLE_LABELS[task.assigneeRole] ?? task.assigneeRole}</span>
            </span>
          </span>
        </Property>
        <Property label="Bergan">{task.createdByName ?? "—"}</Property>
        <Property label="Yaratilgan">{formatDateTime(task.createdAt)}</Property>
        <Property label="Muddat">
          {task.dueDate ? (
            <span className="flex flex-wrap items-center gap-2">
              {formatDay(task.dueDate)}
              {due && task.status !== "completed" && <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${due.tone}`}>{due.label}</span>}
            </span>
          ) : <span className="font-normal text-gray-400">Belgilanmagan</span>}
        </Property>
        {task.kpiAmount > 0 && (
          <Property label="KPI">
            <span className="flex flex-wrap items-center gap-2">
              {money(task.kpiAmount)}
              {task.kpiAwarded ? <Badge className="bg-green-100 text-green-700">Xodimga yozildi</Badge> : <span className="text-xs font-normal text-gray-500">100% bajarilganda yoziladi</span>}
            </span>
          </Property>
        )}
        <Property label="Bajariliş">
          <span className="block">
            <span className="block h-2 max-w-[260px] overflow-hidden rounded-full bg-gray-100" role="progressbar" aria-valuenow={task.progress} aria-valuemin={0} aria-valuemax={100}>
              <span className={`block h-full rounded-full ${task.overdue ? "bg-red-500" : "bg-green-500"}`} style={{ width: `${task.progress}%` }} />
            </span>
            <span className="mt-1.5 block text-xs"><b className="tabular-nums">{task.progress}%</b> <span className="font-normal text-gray-500">· {task.doneSteps}/{task.totalSteps} bosqiç</span></span>
          </span>
        </Property>
      </dl>

      {task.description && (
        <div className="px-6 pt-3">
          <p className="whitespace-pre-line rounded-xl bg-gray-50 px-4 py-3.5 text-sm leading-6 text-gray-700">{task.description}</p>
        </div>
      )}
      {(task.images?.length ?? 0) > 0 && (
        <div className="px-6 pt-1">
          <TaskImageGallery images={task.images} />
        </div>
      )}

      <section className="px-6 pb-6 pt-5" aria-label="Bosqiçlar">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-gray-900">
          Bosqiçlar <span className="rounded-md bg-gray-100 px-1.5 py-0.5 text-xs font-semibold text-gray-600">{task.totalSteps}</span>
        </h3>
        <StepList task={task} canAct={canAct} busy={busy} onComplete={(stepId) => void complete(stepId)} />
        {canAct && <p className="mt-3 text-xs text-gray-500">Bajargaç, «Bajarildi deb belgilaş» tugmasini bosing.</p>}
      </section>
    </Drawer>
  );
}

/** KPI oladigan rollar (serverdagi KPI_ROLES bilan bir xil): KPI summasi qo'yilsa faqat shular tanlanadi. */
const KPI_ROLES = ["manager", "examiner", "teacher", "author", "warehouse", "branch", "yurist", "accountant", "support_teacher"];

/** Yangi vazifa yoki (task berilsa) mavjudini tahrirlash: bajarilgan bosqichlar o'zgarmaydi, yangilari oxiriga qo'shiladi. */
/** Bugundan `days` kun keyingi sana (YYYY-MM-DD, mahalliy vaqt). */
function dateAfter(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function TaskDialog({ task, assignees, templates = [], fromTemplate, onClose, onSaved, onTemplateSaved }: {
  task?: Task;
  assignees: TaskAssignee[];
  templates?: TaskTemplate[];
  fromTemplate?: TaskTemplate;
  onClose: () => void;
  onSaved: () => void;
  onTemplateSaved?: (template: TaskTemplate) => void;
}) {
  const [title, setTitle] = useState(task?.title ?? fromTemplate?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? fromTemplate?.description ?? "");
  const [images, setImages] = useState<string[]>(task?.images ?? fromTemplate?.images ?? []);
  const [templateId, setTemplateId] = useState(fromTemplate ? String(fromTemplate.id) : "");
  const [saveTemplate, setSaveTemplate] = useState(false);
  const me = getAdminUser();
  const isSuper = me?.role === "superadmin";
  const [target, setTarget] = useState<"person" | "role">("person");
  const [assigneeId, setAssigneeId] = useState(task ? String(task.assigneeId) : "");
  const [assigneeRole, setAssigneeRole] = useState("");
  const [kpi, setKpi] = useState(task && task.kpiAmount > 0 ? String(task.kpiAmount) : fromTemplate && fromTemplate.kpiAmount > 0 && isSuper ? String(fromTemplate.kpiAmount) : "");
  const [dueDate, setDueDate] = useState(task?.dueDate ?? (fromTemplate?.dueDays != null ? dateAfter(fromTemplate.dueDays) : ""));
  const withKpi = (Number(kpi) || 0) > 0;
  const roleOptions = useMemo(() => {
    const counts = new Map<string, number>();
    assignees.filter((person) => !withKpi || KPI_ROLES.includes(person.role)).forEach((person) => counts.set(person.role, (counts.get(person.role) ?? 0) + 1));
    return [...counts.entries()];
  }, [assignees, withKpi]);
  const kpiEditable = isSuper && (!task || (task.status !== "completed" && !task.kpiAwarded));
  const [steps, setSteps] = useState<Array<{ title: string; files: TaskFile[] }>>(
    task ? [] : fromTemplate ? fromTemplate.steps.map((step) => ({ title: step.title, files: [...step.files] })) : [{ title: "", files: [] }, { title: "", files: [] }],
  );

  /** Tayyor vazifani tanlasa, oyna shu bilan to'ladi; keyin xohlagancha o'zgartirsa bo'ladi. */
  function applyTemplate(id: string) {
    setTemplateId(id);
    const chosen = templates.find((item) => String(item.id) === id);
    if (!chosen) return;
    setTitle(chosen.title);
    setDescription(chosen.description);
    setImages([...chosen.images]);
    setSteps(chosen.steps.map((step) => ({ title: step.title, files: [...step.files] })));
    setDueDate(chosen.dueDays != null ? dateAfter(chosen.dueDays) : "");
    if (isSuper) setKpi(chosen.kpiAmount > 0 ? String(chosen.kpiAmount) : "");
    setSaveTemplate(false);
  }
  const [oldFiles, setOldFiles] = useState<Record<number, TaskFile[]>>(() => Object.fromEntries((task?.steps ?? []).map((step) => [step.id, step.files ?? []])));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const setStep = (index: number, patch: Partial<{ title: string; files: TaskFile[] }>) => setSteps((current) => current.map((item, i) => (i === index ? { ...item, ...patch } : item)));

  async function submit(event: FormEvent) {
    event.preventDefault();
    const cleaned = steps.map((step) => ({ title: step.title.trim(), files: step.files })).filter((step) => step.title);
    if (steps.some((step) => !step.title.trim() && step.files.length)) return setError("Fayl biriktirilgan bosqiçga nom yozing.");
    const stepFiles = (task?.steps ?? [])
      .filter((step) => JSON.stringify(step.files ?? []) !== JSON.stringify(oldFiles[step.id] ?? []))
      .map((step) => ({ id: step.id, files: oldFiles[step.id] ?? [] }));
    if (target === "person" && !assigneeId) return setError("Xodimni tanlang.");
    if (target === "role" && !assigneeRole) return setError("Rolni tanlang.");
    const kpiValue = Number(kpi) || 0;
    if (kpiValue < 0 || !Number.isInteger(kpiValue)) return setError("KPI summasi butun va manfiy bölmagan son bölsin.");
    if (!task && cleaned.length === 0) return setError("Kamida bitta bosqiç yozing.");
    setSaving(true);
    setError("");
    try {
      if (task) {
        await updateTask(task.id, {
          title: title.trim(),
          description: description.trim(),
          assigneeId: Number(assigneeId),
          ...(kpiEditable && kpiValue !== task.kpiAmount ? { kpiAmount: kpiValue } : {}),
          dueDate,
          addSteps: cleaned.map((item) => ({ title: item.title, ...(item.files.length ? { files: item.files } : {}) })),
          ...(stepFiles.length ? { stepFiles } : {}),
          images,
        });
      } else {
        if (saveTemplate) {
          // Avval tayyor vazifa: u saqlanmasa, vazifa ham berilmaydi (qayta bosganda ikki marta berilib qolmasin).
          const due = dueDate ? Math.max(0, Math.round((new Date(`${dueDate}T12:00:00`).getTime() - new Date(`${dateAfter(0)}T12:00:00`).getTime()) / 86_400_000)) : null;
          onTemplateSaved?.(await createTaskTemplate({
            title: title.trim(), description: description.trim(), images, steps: cleaned, dueDays: due,
            ...(isSuper ? { kpiAmount: kpiValue } : {}),
          }));
          setSaveTemplate(false);
        }
        await createTask({
          title: title.trim(),
          description: description.trim() || undefined,
          ...(target === "role" ? { assigneeRole } : { assigneeId: Number(assigneeId) }),
          ...(isSuper && kpiValue > 0 ? { kpiAmount: kpiValue } : {}),
          dueDate: dueDate || undefined,
          steps: cleaned.map((item) => ({ title: item.title, ...(item.files.length ? { files: item.files } : {}) })),
          ...(images.length ? { images } : {}),
        });
      }
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Vazifani saqlab bölmadi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog title={task ? "Vazifani tahrirlaş" : "Yangi vazifa"} onClose={onClose} onSubmit={submit} wide>
      {error && <ErrorNote message={error} />}
      {!task && templates.length > 0 && (
        <label className="block rounded-xl border border-green-200 bg-green-50/60 p-3 text-sm font-semibold text-gray-700">
          Tayyor vazifadan töldiriş
          <select className={`${inputClass} mt-1`} value={templateId} onChange={(event) => applyTemplate(event.target.value)}>
            <option value="">Tanlang… ({templates.length} ta)</option>
            {templates.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
          <span className="mt-1 block text-xs font-normal text-gray-500">Tanlasangiz, nom, bosqiçlar va fayllar özi töladi. Keyin xohlagancha özgartiring.</span>
        </label>
      )}
      <label className="block text-sm font-semibold text-gray-700">
        Vazifa nomi
        <input className={`${inputClass} mt-1`} value={title} onChange={(event) => setTitle(event.target.value)} required minLength={2} maxLength={200} placeholder="Masalan: Yangi guruhlarni şakllantiriş" />
      </label>
      <label className="block text-sm font-semibold text-gray-700">
        Izoh
        <textarea className={`${inputClass} mt-1`} rows={2} value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} />
      </label>
      <TaskImagePicker value={images} onChange={setImages} />
      <div className="text-sm font-semibold text-gray-700">
        Kimga beriladi
        {!task && (
          <div role="tablist" className="mb-2 mt-1 inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5">
            {([["person", "Bitta xodimga"], ["role", "Butun rolga"]] as const).map(([value, label]) => (
              <button key={value} type="button" role="tab" aria-selected={target === value} onClick={() => setTarget(value)} className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${target === value ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-800"}`}>{label}</button>
            ))}
          </div>
        )}
        {target === "person" ? (
          <AssigneePicker assignees={assignees} value={assigneeId} onChange={setAssigneeId} roleLabel={(key) => ROLE_LABELS[key] ?? key} />
        ) : (
          <div className="mt-1">
            <select className={inputClass} value={assigneeRole} onChange={(event) => setAssigneeRole(event.target.value)} aria-label="Rol">
              <option value="">Rolni tanlang…</option>
              {roleOptions.map(([role, count]) => <option key={role} value={role}>{ROLE_LABELS[role] ?? role} — {count} ta xodim</option>)}
            </select>
            <p className="mt-1 text-xs font-normal text-gray-500">Şu roldagi har bir faol xodimga alohida vazifa yaratiladi; har kim özinikini bajaradi.{withKpi && " KPI summasi borligi uçun faqat KPI oladigan rollar körinadi."}</p>
          </div>
        )}
      </div>
      {(isSuper || (task && task.kpiAmount > 0)) && (
        <label className="block max-w-xs text-sm font-semibold text-gray-700">
          Bajarilsa KPI (söm)
          <MoneyInput min={0} value={kpi} onChange={(event) => setKpi(event.target.value)} className={`${inputClass} mt-1`} placeholder="KPI berilmaydi" disabled={!kpiEditable} />
          <span className="mt-1 block text-xs font-normal text-gray-500">
            {kpiEditable ? "Oxirgi bosqiç bajarilganda xodimning KPI’siga yoziladi. Böş qolsa, KPI berilmaydi." : "Bajarilgan vazifaning KPI’sini özgartirib bölmaydi."}
          </span>
        </label>
      )}
      <label className="block max-w-xs text-sm font-semibold text-gray-700">
        Muddat
        <DayInput className={`${inputClass} mt-1`} value={dueDate} onChange={(v) => setDueDate(v)} />
      </label>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-gray-700">Bosqiçlar (ketma-ket bajariladi)</legend>
        <ol className="space-y-2">
          {task?.steps.map((step) => (
            <li key={step.id} className="flex items-start gap-2">
              <span className={`mt-1.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${step.completedAt ? "bg-[#ff3b47] text-white" : "bg-gray-100 text-gray-600"}`}>{step.position}</span>
              <div className="min-w-0 flex-1">
                <span className="block rounded-xl bg-gray-50 px-3.5 py-2.5 text-sm text-gray-600">{step.title}{step.completedAt && " ✓"}</span>
                <StepFilesPicker label={`${step.position}-bosqiç`} value={oldFiles[step.id] ?? []} onChange={(files) => setOldFiles((current) => ({ ...current, [step.id]: files }))} />
              </div>
            </li>
          ))}
          {steps.map((step, index) => (
            <li key={index} className="flex items-start gap-2">
              <span className="mt-1.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-green-100 text-xs font-bold text-green-700">{(task?.steps.length ?? 0) + index + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
  <input className={inputClass} value={step.title} onChange={(event) => setStep(index, { title: event.target.value })} maxLength={200} placeholder={`${(task?.steps.length ?? 0) + index + 1}-bosqich`} aria-label={`${(task?.steps.length ?? 0) + index + 1}-bosqich`} />
              {(task || steps.length > 1) && (
                <button type="button" onClick={() => setSteps((current) => current.filter((_, i) => i !== index))} aria-label={`${index + 1}-bosqichni olib tashlash`} className="rounded-lg p-2 text-gray-400 hover:bg-gray-100">
                  <X size={16} />
                </button>
              )}
                </div>
                <StepFilesPicker label={`${(task?.steps.length ?? 0) + index + 1}-bosqiç`} value={step.files} onChange={(files) => setStep(index, { files })} />
              </div>
            </li>
          ))}
        </ol>
        {(task?.steps.length ?? 0) + steps.length < 30 && (
          <button type="button" onClick={() => setSteps((current) => [...current, { title: "", files: [] }])} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-green-700 hover:underline">
            <Plus size={15} /> Bosqiç qöşiş
          </button>
        )}
      </fieldset>
      {!task && !templateId && (
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" className="h-4 w-4 accent-green-600" checked={saveTemplate} onChange={(event) => setSaveTemplate(event.target.checked)} />
          Tayyor vazifalarga ham saqlaş (keyin qayta yozmaslik uçun)
        </label>
      )}
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" className={secondaryButton} onClick={onClose}>Bekor qiliş</button>
        <button type="submit" className={primaryButton} disabled={saving}>{saving ? "Saqlanmoqda…" : task ? "Saqlaş" : "Vazifani beriş"}</button>
      </div>
    </Dialog>
  );
}

type Filter = "all" | "overdue" | "in_progress" | "pending" | "completed";
type SortKey = "urgent" | "new";

const RANK: Record<TaskStatus, number> = { in_progress: 1, pending: 2, completed: 3 };
function compareUrgent(a: Task, b: Task) {
  const rank = (task: Task) => (task.overdue ? 0 : RANK[task.status]);
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
  if (a.dueDate !== b.dueDate) return (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999");
  return b.id - a.id;
}

/** Holat bo'yicha filtr: sonli ixcham chiplar (bosilsa ro'yxat shu holat bilan cheklanadi). */
function FilterChips({ counts, filter, onFilter }: { counts: Record<Filter, number>; filter: Filter; onFilter: (value: Filter) => void }) {
  const chips: Array<{ key: Filter; label: string; alert?: boolean }> = [
    { key: "all", label: "Jami" },
    { key: "overdue", label: "Muddati ötgan", alert: true },
    { key: "in_progress", label: "Jarayonda" },
    { key: "pending", label: "Boşlanmagan" },
    { key: "completed", label: "Bajarilgan" },
  ];
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Holat böyiça filtr">
      {chips.map((chip) => {
        const on = filter === chip.key;
        const hot = Boolean(chip.alert) && counts[chip.key] > 0;
        return (
          <button
            key={chip.key}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onFilter(chip.key)}
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition ${on ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"}`}
          >
            {chip.label}
            <span className={`min-w-[1.5rem] rounded-full px-1.5 py-0.5 text-center text-xs tabular-nums ${on ? "bg-white/20 text-white" : hot ? "bg-red-100 text-red-700" : "bg-gray-100 text-gray-600"}`}>{counts[chip.key]}</span>
          </button>
        );
      })}
    </div>
  );
}

function SideCard({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm" aria-label={title}>
      <h3 className="text-sm font-bold text-gray-900">{title}</h3>
      {hint && <p className="mt-0.5 text-xs text-gray-500">{hint}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** Yon ustun: eng yaqin muddatlar (bosilsa vazifa paneli ochiladi). */
function UpcomingDeadlines({ tasks, onOpen }: { tasks: Task[]; onOpen: (id: number) => void }) {
  const items = tasks
    .filter((task) => task.status !== "completed" && task.dueDate)
    .sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""))
    .slice(0, 5);
  return (
    <SideCard title="Yaqin muddatlar" hint="Bajarilmagan vazifalar, muddati böyiça">
      {items.length === 0 ? (
        <div className="flex items-start gap-3 rounded-xl bg-gray-50 px-4 py-3.5">
          <CalendarClock size={20} className="mt-0.5 shrink-0 text-gray-400" aria-hidden />
          <p className="text-sm text-gray-500"><b className="block font-semibold text-gray-700">Muddatli faol vazifa yöq</b>Vazifaga muddat qöysangiz, yaqinlaşganda şu yerda körinadi.</p>
        </div>
      ) : (
        <ul className="-mx-2 divide-y divide-gray-100">
          {items.map((task) => {
            const due = dueInfo(task);
            return (
              <li key={task.id}>
                <button type="button" onClick={() => onOpen(task.id)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-gray-50">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-gray-900">{task.title}</span>
                    <span className="block truncate text-xs text-gray-500">{task.assigneeName}</span>
                  </span>
                  {due && <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${due.tone}`}>{due.label}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </SideCard>
  );
}

/** Yon ustun (direktor uchun): xodimlar kesimida bajarilish; bosilsa ro'yxat shu xodim bo'yicha filtrlanadi. */
function StaffSummary({ stats, selectedId, onSelect }: { stats: TaskStats; selectedId: string; onSelect: (id: string) => void }) {
  if (stats.byAssignee.length === 0) return null;
  return (
    <SideCard title="Xodimlar kesimida" hint="Bosilsa röyxat şu xodim böyiça çiqadi">
      <ul className="-mx-2 space-y-0.5">
        {stats.byAssignee.map((row) => {
          const on = selectedId === String(row.assigneeId);
          return (
            <li key={row.assigneeId}>
              <button
                type="button"
                aria-current={on ? "true" : undefined}
                onClick={() => onSelect(on ? "" : String(row.assigneeId))}
                style={on ? { boxShadow: "0 0 0 2px #111a2e" } : undefined}
                className={`block w-full rounded-xl px-2 py-2.5 text-left transition ${on ? "bg-white" : "hover:bg-gray-50"}`}
              >
                <span className="flex items-center gap-2.5">
                  <Avatar name={row.fullName} size="h-8 w-8" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-gray-900">{row.fullName}</span>
                    <span className="block truncate text-xs text-gray-500">{ROLE_LABELS[row.role] ?? row.role}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-semibold tabular-nums text-gray-900">{row.completed}/{row.total}</span>
                    {row.overdue > 0 && <span className="block text-xs font-semibold text-red-600">{row.overdue} keçikkan</span>}
                  </span>
                </span>
                <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-gray-100">
                  <span className={`block h-full rounded-full ${row.overdue > 0 ? "bg-red-500" : "bg-green-500"}`} style={{ width: `${row.completionRate}%` }} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </SideCard>
  );
}

/** Kim kimga vazifa beradi (serverdagi ASSIGNER_TARGETS bilan bir xil). */
const GIVES_TO: Record<string, string> = {
  manager: "öqituvçilarga",
  head_manager: "menejer, imtihonçi va öqituvçilarga",
  head_teacher: "öqituvçi va support öqituvçilarga",
  chief_accountant: "moliyaçilarga",
};

export default function TasksPage() {
  const role = getAdminUser()?.role;
  const isSuperadmin = role === "superadmin";
  const isAdmin = isSuperadmin || role === "manager" || role === "head_manager" || role === "head_teacher" || role === "chief_accountant";
  const [tasks, setTasks] = useState<Task[]>([]);
  const [assignees, setAssignees] = useState<TaskAssignee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<Task | "new" | { template: TaskTemplate } | null>(null);
  const [templates, setTemplates] = useState<TaskTemplate[]>([]);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [assigneeId, setAssigneeId] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("urgent");
  const [stats, setStats] = useState<TaskStats | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [list, report] = await Promise.all([getTasks(), isSuperadmin ? getTaskStats() : Promise.resolve(null)]);
      setTasks(list);
      setStats(report);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Vazifalarni yuklab bölmadi.");
    } finally {
      setLoading(false);
    }
  }, [isSuperadmin]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (isAdmin) getTaskAssignees().then(setAssignees).catch(() => undefined);
    if (isAdmin) getTaskTemplates().then(setTemplates).catch(() => undefined);
  }, [isAdmin]);

  const counts = useMemo<Record<Filter, number>>(() => ({
    all: tasks.length,
    overdue: tasks.filter((task) => task.overdue).length,
    in_progress: tasks.filter((task) => task.status === "in_progress").length,
    pending: tasks.filter((task) => task.status === "pending").length,
    completed: tasks.filter((task) => task.status === "completed").length,
  }), [tasks]);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    const list = tasks.filter((task) => {
      if (filter === "overdue" ? !task.overdue : filter !== "all" && task.status !== filter) return false;
      if (assigneeId && String(task.assigneeId) !== assigneeId) return false;
      return !term || hasText(`${task.title} ${task.assigneeName} ${task.description}`, term);
    });
    return list.sort(sort === "urgent" ? compareUrgent : (a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [tasks, filter, assigneeId, query, sort]);

  const openTask = tasks.find((task) => task.id === openId);
  const filtered = filter !== "all" || assigneeId !== "" || query.trim() !== "";
  const reset = () => { setFilter("all"); setAssigneeId(""); setQuery(""); };

  return (
    <div className="space-y-5">
      <PageHeader
        icon={<ClipboardCheck size={24} />}
        title="Vazifalar"
        description={isSuperadmin ? "Xodimlarga bosqiçma-bosqiç vazifa bering va bajarilişini kuzating." : isAdmin ? `Yoshulli bergan vazifalarni bajaring, ${GIVES_TO[role ?? ""] ?? "xodimlarga"} esa özingiz vazifa bering.` : "Sizga berilgan vazifalar va ularning bosqiçlari."}
        actions={
          <>
            <button type="button" className={secondaryButton} onClick={() => void load()} aria-label="Yangilaş" disabled={loading}><RefreshCw size={16} className={loading ? "animate-spin" : ""} /></button>
            {isAdmin && <button type="button" className={secondaryButton} onClick={() => setTemplatesOpen(true)}><ClipboardList size={17} /> Tayyor vazifalar{templates.length ? ` (${templates.length})` : ""}</button>}
            {isAdmin && <button type="button" className={primaryButton} onClick={() => setDialog("new")}><Plus size={17} /> Yangi vazifa</button>}
          </>
        }
      />

      <FilterChips counts={counts} filter={filter} onFilter={setFilter} />

      {error && <ErrorNote message={error} />}
      {loading && tasks.length === 0 ? (
        <p className="p-10 text-center text-sm text-gray-500" role="status">Yuklanmoqda…</p>
      ) : tasks.length === 0 ? (
        <div className="rounded-2xl border border-gray-200 bg-white">
          <EmptyState icon={<ClipboardCheck size={40} />} title="Vazifalar yöq" text={isAdmin ? "«Yangi vazifa» tugmasi bilan birinçi vazifani bering." : "Hozirça sizga vazifa berilmagan."} />
        </div>
      ) : (
        <div className="grid items-start gap-5 2xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <label className="relative min-w-[220px] flex-1">
                <span className="sr-only">Qidiriş</span>
                <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden />
                <input className={`${inputClass} pl-10`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Vazifa yoki xodim böyiça qidiriş" />
              </label>
              {isAdmin && (
                <FilterSelect label="Xodim" value={assigneeId} onChange={setAssigneeId} options={assignees.map((person) => ({ value: String(person.id), label: person.fullName }))} />
              )}
              <label className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600">
                Tartib
                <select className={`${inputClass} w-auto`} value={sort} onChange={(event) => setSort(event.target.value as SortKey)}>
                  <option value="urgent">Dolzarblari avval</option>
                  <option value="new">Yangilari avval</option>
                </select>
              </label>
              {filtered && <button type="button" className="text-sm font-semibold text-green-700 hover:underline" onClick={reset}>Filtrni tozalaş</button>}
            </div>

            {visible.length === 0 ? (
              <div className="rounded-2xl border border-gray-200 bg-white">
                <EmptyState icon={<Search size={36} />} title="Bu filtr böyiça vazifa yöq" text="Boşqa holat tanlang yoki filtrni tozalang." />
              </div>
            ) : (
              <div className="space-y-3">
                {visible.map((task) => (
                  <TaskRow key={task.id} task={task} active={task.id === openId} onOpen={() => setOpenId(task.id)} />
                ))}
                {isAdmin && (
                  <button type="button" onClick={() => setDialog("new")} className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-gray-300 px-5 py-5 text-sm font-semibold text-gray-500 transition hover:border-gray-400 hover:bg-white/60 hover:text-gray-800">
                    <Plus size={18} /> Yangi vazifa qöşiş
                  </button>
                )}
              </div>
            )}
          </div>

          <aside className="grid items-start gap-5 md:grid-cols-2 2xl:grid-cols-1" aria-label="Qöşimça ma‘lumot">
            <UpcomingDeadlines tasks={tasks} onOpen={setOpenId} />
            {stats && <StaffSummary stats={stats} selectedId={assigneeId} onSelect={setAssigneeId} />}
          </aside>
        </div>
      )}

      {openTask && <TaskDrawer task={openTask} isAdmin={isAdmin} onClose={() => setOpenId(null)} onChanged={() => void load()} onError={setError} onEdit={() => setDialog(openTask)} />}

      {templatesOpen && (
        <TaskTemplatesDialog
          templates={templates}
          onClose={() => setTemplatesOpen(false)}
          onChanged={setTemplates}
          onUse={(template) => { setTemplatesOpen(false); setDialog({ template }); }}
        />
      )}
      {dialog && (
        <TaskDialog
          task={dialog === "new" || "template" in dialog ? undefined : dialog}
          fromTemplate={dialog !== "new" && "template" in dialog ? dialog.template : undefined}
          templates={templates}
          assignees={assignees}
          onClose={() => setDialog(null)}
          onSaved={() => { setDialog(null); void load(); }}
          onTemplateSaved={(saved) => setTemplates((current) => [...current, saved].sort((a, b) => a.title.localeCompare(b.title)))}
        />
      )}
    </div>
  );
}
