import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, Lock } from 'lucide-react';
import { completeTaskStep, getTasks, type Task } from '../services/tasksApi';
import { getMyRetakes, retakeDone, retakeToSupport, type Makeup } from '../makeups/makeupsApi';
import { getCoursePlan, listCoursePlans, type CoursePlan, type CoursePlanSummary } from '../services/coursePlansApi';
import { cancelCredit, getMyCredit, requestCredit, STATUS_LABEL as CREDIT_STATUS, type CreditLoan, type CreditProfile } from '../services/creditsApi';
import { TaskImageGallery } from '../components/TaskImages';
import { ConfirmSheet, Empty, Loading, Notice, Sheet } from './mobile/ui';
import { haptic } from './mobile/telegramChrome';
import './mobile-extras.css';

const fail = (cause: unknown, fallback: string) => (cause instanceof Error ? cause.message : fallback);
const MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
const shortDate = (value: string) => { const d = new Date(value.length === 10 ? `${value}T12:00:00` : value); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
const som = (value: number) => `${new Intl.NumberFormat('uz-UZ').format(Math.round(value))} söm`;

function PageTitle({ title, lead }: { title: string; lead?: string }) {
  return <header className="mx-head"><h1>{title}</h1>{lead && <p>{lead}</p>}</header>;
}

/* ---------- Vazifalar (Murojaatlar ekrani ichida) ---------- */
function taskDue(task: Task): { text: string; tone: 'late' | 'soon' | 'ok' } | null {
  if (!task.dueDate) return null;
  const due = new Date(`${task.dueDate}T12:00:00`); const now = new Date(); now.setHours(12, 0, 0, 0);
  const days = Math.round((due.getTime() - now.getTime()) / 86_400_000);
  if (task.status === 'completed') return { text: shortDate(task.dueDate), tone: 'ok' };
  if (days < 0) return { text: `${-days} kun keçikdi`, tone: 'late' };
  if (days === 0) return { text: 'Bugun', tone: 'soon' };
  if (days === 1) return { text: 'Ertaga', tone: 'soon' };
  return { text: `${shortDate(task.dueDate)} gaça`, tone: 'ok' };
}

export function MobileTasks({ onCount }: { onCount?: (open: number) => void }) {
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<{ task: Task; stepId: number; title: string } | null>(null);
  const load = useCallback(async () => {
    try { const list = await getTasks(); setTasks(list); onCount?.(list.filter((t) => t.status !== 'completed').length); setError(''); }
    catch (cause) { setError(fail(cause, 'Vazifalarni yuklab bölmadi.')); setTasks([]); }
  }, [onCount]);
  useEffect(() => { void load(); }, [load]);

  async function complete() {
    if (!confirm) return;
    try { const next = await completeTaskStep(confirm.task.id, confirm.stepId); haptic.success(); setTasks((cur) => cur?.map((t) => (t.id === next.id ? next : t)) ?? cur); }
    catch (cause) { setError(fail(cause, 'Belgilab bölmadi.')); }
    finally { setConfirm(null); }
  }

  const active = (tasks ?? []).filter((t) => t.status !== 'completed');
  const done = (tasks ?? []).filter((t) => t.status === 'completed');
  if (!tasks) return error ? <Notice tone="error">{error}</Notice> : <Loading />;
  return <>
    {error && <Notice tone="error">{error}</Notice>}
    {active.length === 0 && <Empty title="Faol vazifa yöq" text="Rahbariyat vazifa bersa, u şu yerda qadamlari bilan çiqadi." />}
    <ul className="mx-cards">
      {[...active, ...done].map((task) => {
        const due = taskDue(task); const isOpen = openId === task.id; const next = task.steps.find((s) => !s.completedAt);
        return <li key={task.id} className={`mx-card${task.status === 'completed' ? ' is-done' : ''}`}>
          <button type="button" className="mx-card-hit" aria-expanded={isOpen} onClick={() => { haptic.tap(); setOpenId(isOpen ? null : task.id); }}>
            <span className="mx-card-main">
              <b>{task.title}</b>
              <span>{task.createdByName ? `${task.createdByName} · ` : ''}{task.doneSteps}/{task.totalSteps} qadam{task.kpiAmount > 0 ? ` · KPI ${som(task.kpiAmount)}` : ''}</span>
              <i className="mx-bar"><i style={{ width: `${task.progress}%` }} /></i>
            </span>
            <span className="mx-card-side">{due && <em className={`tone-${due.tone}`}>{due.text}</em>}<ChevronDown size={18} className={isOpen ? 'is-up' : ''} /></span>
          </button>
          {isOpen && <div className="mx-card-body">
            {task.description && <p className="mx-desc">{task.description}</p>}
            <TaskImageGallery images={task.images} />
            <ol className="mx-steps">
              {task.steps.map((step) => {
                const isDone = Boolean(step.completedAt); const isNext = step.id === next?.id;
                return <li key={step.id} className={isDone ? 'is-done' : isNext ? 'is-next' : 'is-locked'}>
                  <span className="mx-step-mark">{isDone ? <Check size={14} /> : isNext ? step.position : <Lock size={12} />}</span>
                  <span className="mx-step-t">{step.title}{isDone && step.completedAt && <small>{shortDate(step.completedAt)}</small>}</span>
                  {isNext && <button type="button" className="mx-pill" onClick={() => setConfirm({ task, stepId: step.id, title: step.title })}>Bajarildi</button>}
                </li>;
              })}
            </ol>
          </div>}
        </li>;
      })}
    </ul>
    {confirm && <ConfirmSheet title="Qadam bajarildimi?" text={confirm.title} confirmLabel="Ha, bajarildi" onConfirm={() => void complete()} onCancel={() => setConfirm(null)} />}
  </>;
}

/* ---------- Qayta o'tish ---------- */
export function MobileRetakes() {
  const [items, setItems] = useState<Makeup[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<number | null>(null);
  const [toSupport, setToSupport] = useState<Makeup | null>(null);
  const load = useCallback(() => { getMyRetakes().then(setItems).catch((cause: Error) => { setError(cause.message); setItems([]); }); }, []);
  useEffect(() => { load(); }, [load]);
  async function run(id: number, job: () => Promise<unknown>) {
    setBusy(id); setError('');
    try { await job(); haptic.success(); load(); } catch (cause) { setError(fail(cause, 'Amal bajarilmadi.')); } finally { setBusy(null); }
  }
  const open = (items ?? []).filter((i) => i.status === 'open');
  const closed = (items ?? []).filter((i) => i.status !== 'open');
  return <div className="mx-page">
    <PageTitle title="Qayta ötiş" lead="Öquvçi mavzu testining 1 yoki 2-darajasidan past natija olsa, mavzuni qayta ötib berasiz. Ötolmasangiz, supportga ötkazing." />
    {error && <Notice tone="error">{error}</Notice>}
    {!items ? <Loading /> : open.length === 0 ? <Empty title="Qayta ötiladigan mavzu yöq" text="Öquvçi mavzu testidan past natija olsa, şu yerda çiqadi." /> : <ul className="mx-cards">
      {open.map((item) => <li key={item.id} className="mx-card">
        <div className="mx-card-pad">
          <b>{item.studentName}</b>
          <span className="mx-meta">{item.groupName} · dars {shortDate(item.lessonDate)}</span>
          <p className="mx-topic">{item.topic || item.lessonTopic}</p>
          {item.note && <p className="mx-desc">{item.note}</p>}
          <div className="mx-actions">
            <button type="button" className="m-btn" disabled={busy === item.id} onClick={() => void run(item.id, () => retakeDone(item.id))}>Qayta ötdim</button>
            <button type="button" className="m-btn is-soft" disabled={busy === item.id} onClick={() => setToSupport(item)}>Supportga</button>
          </div>
        </div>
      </li>)}
    </ul>}
    {closed.length > 0 && <section className="mx-section"><h2>Yopilganlar</h2><ul className="mx-plain">
      {closed.slice(0, 30).map((item) => <li key={item.id}><span><b>{item.studentName}</b> · {item.topic || item.lessonTopic}</span>
        <em className={item.status === 'done' ? 'tone-ok' : ''}>{item.status === 'done' ? `Ötildi${item.completedAt ? ` · ${shortDate(item.completedAt)}` : ''}` : 'Bekor'}</em></li>)}
    </ul></section>}
    {toSupport && <ConfirmSheet title="Supportga ötkazilsinmi?" text={`${toSupport.studentName}: «${toSupport.topic || toSupport.lessonTopic}» mavzusini support ötadi va bu dars puli unga yoziladi.`}
      confirmLabel="Supportga ötkaziş" onConfirm={() => { const id = toSupport.id; setToSupport(null); void run(id, () => retakeToSupport(id)); }} onCancel={() => setToSupport(null)} />}
  </div>;
}

/* ---------- Kurs rejasi (faqat ko'rish) ---------- */
export function MobileCoursePlan() {
  const [subjects, setSubjects] = useState<CoursePlanSummary[] | null>(null);
  const [selected, setSelected] = useState('');
  const [plan, setPlan] = useState<CoursePlan | null>(null);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState<number | null>(null);
  useEffect(() => {
    listCoursePlans().then((list) => { setSubjects(list); setSelected(list.find((s) => s.unitCount > 0)?.subject ?? list[0]?.subject ?? ''); })
      .catch((cause: Error) => { setError(cause.message); setSubjects([]); });
  }, []);
  useEffect(() => {
    if (!selected) return;
    setPlan(null);
    getCoursePlan(selected).then(setPlan).catch((cause: Error) => setError(cause.message));
  }, [selected]);
  return <div className="mx-page">
    <PageTitle title="Kurs rejasi" lead="Imtihonçi tasdiqlagan mavzular: har birini qanday ötiş va qaçon ötilgan hisoblanişi." />
    {error && <Notice tone="error">{error}</Notice>}
    {!subjects ? <Loading /> : subjects.length === 0 ? <Empty title="Fanlar yöq" text="Sizga guruh biriktirilgaç, fan rejasi şu yerda çiqadi." /> : <>
      {subjects.length > 1 && <div className="mx-chips" role="tablist">{subjects.map((s) => <button key={s.subject} type="button" role="tab" aria-selected={s.subject === selected}
        className={s.subject === selected ? 'is-on' : ''} onClick={() => setSelected(s.subject)}>{s.subject}</button>)}</div>}
      {!plan ? <Loading /> : plan.units.length === 0 ? <Empty title="Reja hali yuklanmagan" text="Imtihonçi yuklagaç, mavzular şu yerda çiqadi." /> : <ol className="mx-topics">
        {plan.units.map((unit) => {
          const isOpen = openId === unit.id; const hasGuide = Boolean(unit.howToTeach || unit.doneCriteria);
          return <li key={unit.id}>
            <button type="button" className="mx-topic-hit" disabled={!hasGuide} aria-expanded={isOpen} onClick={() => setOpenId(isOpen ? null : unit.id)}>
              <i>{unit.position}</i><b>{unit.title}</b>{hasGuide && <ChevronDown size={18} className={isOpen ? 'is-up' : ''} />}
            </button>
            {isOpen && <div className="mx-topic-body">
              {unit.howToTeach && <p><em>Qanday ötiladi</em>{unit.howToTeach}</p>}
              {unit.doneCriteria && <p><em>Ötilgan hisoblanadi</em>{unit.doneCriteria}</p>}
            </div>}
          </li>;
        })}
      </ol>}
    </>}
  </div>;
}

/* ---------- Avans / Qarz ---------- */
const firstInstallment = (amount: number, months: number) => Math.ceil(amount / months / 1000) * 1000;
export function MobileCredit() {
  const [data, setData] = useState<{ profile: CreditProfile; loans: CreditLoan[] } | null>(null);
  const [error, setError] = useState('');
  const [asking, setAsking] = useState(false);
  const [cancelId, setCancelId] = useState<number | null>(null);
  const load = useCallback(() => { getMyCredit().then(setData).catch((cause: Error) => setError(cause.message)); }, []);
  useEffect(() => { load(); }, [load]);
  const profile = data?.profile;
  const hasOpen = (data?.loans ?? []).some((l) => ['pending', 'reviewed', 'approved', 'active'].includes(l.status));
  return <div className="mx-page">
    <PageTitle title="Avans / Qarz" lead="Foizsiz avans: Bosh moliyaçi va Yoshulli tasdiqlaydi, oylikdan teng bölib uşlanadi." />
    {error && <Notice tone="error">{error}</Notice>}
    {!data ? !error && <Loading /> : <>
      <div className="mx-hero">
        <span>Eng köp so‘raş mumkin</span>
        <b>{profile!.eligible ? som(profile!.limit) : '—'}</b>
        {profile!.eligible && <small>{profile!.maxMonths} oygaça</small>}
      </div>
      {!profile!.eligible && profile!.reasons.length > 0 && <div className="mx-reasons"><b>Hozir so‘rab bölmaydi</b><ul>{profile!.reasons.map((r) => <li key={r}>{r}</li>)}</ul></div>}
      {profile!.eligible && !hasOpen && <button type="button" className="m-btn is-block" onClick={() => setAsking(true)}>Avans söraş</button>}
      <section className="mx-section"><h2>Mezonlar</h2><ul className="mx-plain">
        {profile!.criteria.map((c) => <li key={c.key}><span><b>{c.label}</b><small>{c.detail}</small></span><em>{c.ok === null ? '—' : c.ok ? '✓' : '✕'}</em></li>)}
      </ul></section>
      {data.loans.length > 0 && <section className="mx-section"><h2>So‘rovlarim</h2><ul className="mx-cards">
        {data.loans.map((loan) => <li key={loan.id} className="mx-card"><div className="mx-card-pad">
          <span className="mx-row"><b>{som(loan.amount)} · {loan.months} oy</b><em className={`mx-status s-${loan.status}`}>{CREDIT_STATUS[loan.status]}</em></span>
          {loan.amount > 0 && ['active', 'paid'].includes(loan.status) && <><i className="mx-bar"><i style={{ width: `${Math.min(100, Math.round((loan.repaid / loan.amount) * 100))}%` }} /></i>
            <span className="mx-meta">Qaytarilgan: {som(loan.repaid)} / {som(loan.amount)}</span></>}
          {loan.reason && <p className="mx-desc">{loan.reason}</p>}
          {loan.decisionNote && <p className="mx-desc">Izoh: {loan.decisionNote}</p>}
          {(loan.status === 'pending' || loan.status === 'reviewed') && <button type="button" className="mx-link" onClick={() => setCancelId(loan.id)}>Sörovni bekor qiliş</button>}
        </div></li>)}
      </ul></section>}
    </>}
    {asking && profile && <CreditSheet profile={profile} onClose={() => setAsking(false)} onDone={() => { setAsking(false); load(); }} />}
    {cancelId && <ConfirmSheet title="Sörov bekor qilinsinmi?" text="Kerak bölsa keyin qayta söraysiz." confirmLabel="Bekor qiliş" danger
      onConfirm={() => { const id = cancelId; setCancelId(null); cancelCredit(id).then(load).catch((cause: Error) => setError(cause.message)); }} onCancel={() => setCancelId(null)} />}
  </div>;
}

function CreditSheet({ profile, onClose, onDone }: { profile: CreditProfile; onClose: () => void; onDone: () => void }) {
  const [amount, setAmount] = useState(0);
  const [months, setMonths] = useState(Math.min(3, profile.maxMonths));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const installment = amount > 0 ? firstInstallment(amount, months) : 0;
  const tooBig = installment > profile.basis * profile.maxInstallmentShare;
  const monthOptions = useMemo(() => Array.from({ length: profile.maxMonths }, (_, i) => i + 1), [profile.maxMonths]);
  const ok = amount >= 10_000 && amount <= profile.limit && !tooBig;
  async function send() {
    setBusy(true); setError('');
    try { await requestCredit({ amount, months, reason: reason.trim() }); haptic.success(); onDone(); }
    catch (cause) { setError(fail(cause, 'Yuborib bölmadi.')); } finally { setBusy(false); }
  }
  return <Sheet title="Avans söraş" subtitle={`Eng köpi: ${som(profile.limit)}`} onClose={onClose}
    footer={<button type="button" className="m-btn is-block" disabled={!ok || busy} onClick={() => void send()}>{busy ? 'Yuborilmoqda…' : 'Sörov yuboriş'}</button>}>
    <label className="mx-label">Summa
      <input className="mx-input" inputMode="numeric" value={amount ? new Intl.NumberFormat('uz-UZ').format(amount) : ''} placeholder="0"
        onChange={(e) => setAmount(Number(e.target.value.replace(/\D/g, '')) || 0)} />
    </label>
    <p className="mx-label">Necha oyda qaytarasiz</p>
    <div className="mx-chips">{monthOptions.map((m) => <button key={m} type="button" className={m === months ? 'is-on' : ''} onClick={() => setMonths(m)}>{m} oy</button>)}</div>
    {installment > 0 && <p className={`mx-calc${tooBig ? ' is-bad' : ''}`}>Har oy oylikdan: <b>{som(installment)}</b>{tooBig ? ' · oylikning yarmidan köp, muddatni uzaytiring' : ''}</p>}
    <label className="mx-label">Nima uçun kerak<textarea className="m-field" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ixtiyoriy" /></label>
    {error && <Notice tone="error">{error}</Notice>}
  </Sheet>;
}
