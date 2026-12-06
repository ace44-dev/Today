import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarClock, Check, ChevronDown, Lock, RefreshCw, User } from 'lucide-react';
import { completeTaskStep, getTasks, type Task, type TaskStatus } from '../services/tasksApi';
import { demoCompleteStep, demoTasks, isTeacherDemo } from '../services/teacherDemo';
import './tp.css';

const STATUS_LABEL: Record<TaskStatus, string> = { pending: 'Boshlanmagan', in_progress: 'Jarayonda', completed: 'Bajarilgan' };
const MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
const pad = (value: number) => String(value).padStart(2, '0');

function stamp(iso: string) {
  const date = new Date(iso);
  return `${date.getDate()} ${MONTHS[date.getMonth()]}, ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
function dueInfo(task: Task): { text: string; tone: 'late' | 'soon' | 'ok' } | null {
  if (!task.dueDate) return null;
  const due = new Date(`${task.dueDate}T12:00:00`);
  const now = new Date(); now.setHours(12, 0, 0, 0);
  const days = Math.round((due.getTime() - now.getTime()) / 86_400_000);
  const date = `${due.getDate()} ${MONTHS[due.getMonth()]}`;
  if (task.status === 'completed') return { text: date, tone: 'ok' };
  if (days < 0) return { text: `${-days} kun kechikdi`, tone: 'late' };
  if (days === 0) return { text: 'Bugun', tone: 'soon' };
  if (days === 1) return { text: 'Ertaga', tone: 'soon' };
  return { text: `${days} kun · ${date}`, tone: 'ok' };
}
const rank = (task: Task) => (task.overdue ? 0 : task.status === 'in_progress' ? 1 : 2);

export default function TeacherTasksPage() {
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const demo = isTeacherDemo();

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setTasks(demo ? demoTasks() : await getTasks()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Vazifalarni yuklab bo‘lmadi.'); }
    finally { setLoading(false); }
  }, [demo]);
  useEffect(() => { void load(); }, [load]);

  const active = useMemo(() => (tasks ?? []).filter((task) => task.status !== 'completed').sort((a, b) => rank(a) - rank(b) || (a.dueDate ?? '9').localeCompare(b.dueDate ?? '9')), [tasks]);
  const done = useMemo(() => (tasks ?? []).filter((task) => task.status === 'completed'), [tasks]);
  const late = active.filter((task) => task.overdue).length;

  function replaceTask(next: Task) { setTasks((current) => current?.map((task) => (task.id === next.id ? next : task)) ?? current); }

  return <div className="tp-page tp-tpage">
    <header className="tp-head tp-head-row">
      <div>
        <h1>Vazifalar</h1>
        <p>{tasks ? (active.length ? `${active.length} ta faol vazifa${late ? ` · ${late} tasi muddatidan o‘tgan` : ''}` : 'Faol vazifalar yo‘q') : 'Menejer bergan vazifalar'}</p>
      </div>
      <button type="button" className="tp-icon-btn is-bordered" onClick={() => void load()} aria-label="Yangilash" disabled={loading}><RefreshCw size={16} className={loading ? 'tp-spin' : ''} /></button>
    </header>

    {error && <p className="tp-alert" role="alert">{error}</p>}
    {!tasks && !error ? <div className="tp-skeleton-list" aria-busy="true"><i /><i /><i /></div> : tasks && <>
      {active.length ? <div className="tp-tasks">{active.map((task) => <TaskCard key={task.id} task={task} demo={demo} onChanged={replaceTask} />)}</div>
        : <div className="tp-card"><div className="tp-empty"><Check size={22} /><b>{tasks.length ? 'Hamma vazifa bajarilgan' : 'Vazifalar yo‘q'}</b><span>{tasks.length ? 'Yangi vazifa kelganda shu yerda paydo bo‘ladi.' : 'Menejer vazifa bergach, u shu yerda paydo bo‘ladi.'}</span></div></div>}

      {done.length > 0 && <section className="tp-donegroup">
        <button type="button" className="tp-donegroup-toggle" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}><ChevronDown size={16} className="tp-caret" /> Bajarilgan vazifalar <i>{done.length}</i></button>
        {showDone && <div className="tp-tasks">{done.map((task) => <TaskCard key={task.id} task={task} demo={demo} onChanged={replaceTask} />)}</div>}
      </section>}
    </>}
  </div>;
}

function TaskCard({ task, demo, onChanged }: { task: Task; demo: boolean; onChanged: (task: Task) => void }) {
  const [open, setOpen] = useState(task.status !== 'completed');
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const next = task.steps.find((step) => !step.completedAt);
  const due = dueInfo(task);

  async function complete(stepId: number) {
    setBusy(true); setError('');
    try { onChanged(demo ? demoCompleteStep(task, stepId) : await completeTaskStep(task.id, stepId)); setConfirmId(null); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Bosqichni belgilab bo‘lmadi.'); }
    finally { setBusy(false); }
  }

  return <article className={`tp-task is-${task.status} ${task.overdue ? 'is-late' : ''}`}>
    <button type="button" className="tp-task-head" aria-expanded={open} onClick={() => setOpen(!open)}>
      <span className="tp-task-main">
        <span className="tp-task-top">
          <span className={`tp-chip tp-status is-${task.status}`}>{STATUS_LABEL[task.status]}</span>
          {due && <span className={`tp-due is-${due.tone}`}><CalendarClock size={14} /> {due.text}</span>}
        </span>
        <strong>{task.title}</strong>
        <small><User size={13} /> {task.createdByName ?? 'Menejer'}{next && !open && <> · Navbatda: {next.title}</>}</small>
      </span>
      <span className="tp-task-prog">
        <b>{task.doneSteps}<i>/{task.totalSteps}</i></b>
        <span className="tp-task-bar" role="progressbar" aria-valuenow={task.progress} aria-valuemin={0} aria-valuemax={100} aria-label="Bajarilish"><i style={{ width: `${task.progress}%` }} /></span>
      </span>
      <ChevronDown size={18} className="tp-caret" />
    </button>

    {open && <div className="tp-task-body">
      {task.description && <p className="tp-task-desc">{task.description}</p>}
      <ol className="tp-steps">
        {task.steps.map((step, index) => {
          const done = Boolean(step.completedAt);
          const isNext = step.id === next?.id;
          return <li key={step.id} className={`tp-step ${done ? 'is-done' : isNext ? 'is-next' : 'is-locked'}`}>
            <span className="tp-step-mark" aria-hidden="true">{done ? <Check size={14} strokeWidth={3} /> : isNext ? index + 1 : <Lock size={12} />}</span>
            <span className="tp-step-title">{step.title}</span>
            {done && step.completedAt && <time className="tp-step-time">{stamp(step.completedAt)}</time>}
            {isNext && (confirmId === step.id
              ? <span className="tp-step-confirm"><span>Bajarildimi?</span><button type="button" className="tp-btn is-primary" disabled={busy} onClick={() => void complete(step.id)}>Ha, bajarildi</button><button type="button" className="tp-btn" disabled={busy} onClick={() => setConfirmId(null)}>Yo‘q</button></span>
              : <button type="button" className="tp-btn is-primary" onClick={() => setConfirmId(step.id)}><Check size={15} /> Bajarildi</button>)}
          </li>;
        })}
      </ol>
      {error && <p className="tp-alert" role="alert">{error}</p>}
    </div>}
  </article>;
}
