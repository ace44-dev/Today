import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowUp, CheckCheck, ChevronLeft, Plus, Search } from 'lucide-react';
import {
  createTicket, DEPARTMENT_HINT, getTickets, postTicket, seenTicket, setTicketStatus, STATUS_LABEL,
  type Department, type Ticket, type TicketStatus,
} from '../services/ticketsApi';
import { getAdminUser } from '../services/auth';
import { Empty, Loading, Notice, Sheet } from './mobile/ui';
import { haptic, useNativeBack } from './mobile/telegramChrome';
import './mobile-tickets.css';
import { hasText } from '../lib/alphabetFold';

type Data = Awaited<ReturnType<typeof getTickets>>;
type Tab = 'mine' | 'inbox';

const fail = (cause: unknown, fallback: string) => (cause instanceof Error ? cause.message : fallback);
const pad = (n: number) => String(n).padStart(2, '0');
const MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
function listTime(iso: string) {
  const d = new Date(iso), now = new Date();
  if (sameDay(d, now)) return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const y = new Date(now); y.setDate(now.getDate() - 1);
  return sameDay(d, y) ? 'keça' : `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}
function dayLabel(iso: string) {
  const d = new Date(iso), now = new Date();
  if (sameDay(d, now)) return 'Bugun';
  const y = new Date(now); y.setDate(now.getDate() - 1);
  return sameDay(d, y) ? 'Keça' : `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}
const clock = (iso: string) => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';
const TONE = ['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#f43f5e', '#14b8a6', '#6366f1'];
const toneOf = (key: string) => TONE[[...key].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % TONE.length];
const lastPost = (ticket: Ticket) => ticket.posts[ticket.posts.length - 1];
const closed = (status: TicketStatus) => status === 'resolved' || status === 'rejected';

/**
 * Telegram Mini App'dagi murojaatlar: web «Murojaatlar» sahifasining mobil ko'rinishi.
 * Ro'yxat → suhbat (to'liq ekran, Telegram orqaga tugmasi) → yangi murojaat pastdan chiqadigan varaqda.
 */
export default function MobileTickets({ legacyCount = 0, onLegacy, tasks, tasksCount = 0, meId }: { legacyCount?: number; onLegacy?: () => void; tasks?: ReactNode; tasksCount?: number; meId?: number }) {
  const [section, setSection] = useState<'tickets' | 'tasks'>('tickets');
  const me = meId ? { id: meId } : getAdminUser();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('mine');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try { setData(await getTickets()); setError(''); } catch (cause) { setError(fail(cause, 'Murojaatlarni yuklab bölmadi.')); }
  }, []);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 20_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const hasInbox = (data?.inbox.length ?? 0) > 0 || Boolean(data?.canRoute);
  const unread = useCallback((ticket: Ticket, side: Tab) => (side === 'mine' ? !ticket.authorSeenAt : !ticket.staffSeenAt), []);
  const list = useMemo(() => {
    const source = (tab === 'inbox' ? data?.inbox : data?.mine) ?? [];
    const q = query.trim().toLowerCase();
    const filtered = q ? source.filter((t) => [t.subject, t.authorName, ...t.posts.map((p) => p.text)].some((s) => hasText(s, q))) : source;
    return [...filtered].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [data, tab, query]);
  const unreadIn = (side: Tab) => ((side === 'inbox' ? data?.inbox : data?.mine) ?? []).filter((t) => unread(t, side)).length;

  const opened = useMemo(() => [...(data?.mine ?? []), ...(data?.inbox ?? [])].find((t) => t.id === openId) ?? null, [data, openId]);
  const openSide: Tab = opened && data?.inbox.some((t) => t.id === opened.id) && opened.authorId !== me?.id ? 'inbox' : 'mine';

  function open(ticket: Ticket, side: Tab) {
    haptic.tap();
    setOpenId(ticket.id);
    if (unread(ticket, side)) void seenTicket(ticket.id).then(load).catch(() => undefined);
  }

  if (opened && data) {
    return <TicketChat ticket={opened} side={openSide} departmentLabel={data.departments[opened.department] ?? opened.department} meId={me?.id ?? 0}
      onBack={() => setOpenId(null)} onChange={(next) => setData((cur) => cur && ({
        ...cur,
        mine: cur.mine.map((t) => (t.id === next.id ? next : t)),
        inbox: cur.inbox.map((t) => (t.id === next.id ? next : t)),
      }))} />;
  }

  return <div className="mt-page">
    <header className="mt-head">
      <h1>{section === 'tasks' ? 'Vazifalar' : 'Murojaatlar'}</h1>
      {section === 'tickets' && <button type="button" className="mt-new" onClick={() => { haptic.tap(); setCreating(true); }} aria-label="Yangi murojaat"><Plus size={22} /></button>}
    </header>
    {tasks && <div className="mt-seg mt-top" role="tablist">
      <button type="button" role="tab" aria-selected={section === 'tickets'} className={section === 'tickets' ? 'is-on' : ''} onClick={() => setSection('tickets')}>Murojaatlar{unreadIn('mine') + unreadIn('inbox') > 0 && <i>{unreadIn('mine') + unreadIn('inbox')}</i>}</button>
      <button type="button" role="tab" aria-selected={section === 'tasks'} className={section === 'tasks' ? 'is-on' : ''} onClick={() => setSection('tasks')}>Vazifalar{tasksCount > 0 && <i>{tasksCount}</i>}</button>
    </div>}
    {section === 'tasks' && tasks ? <div className="mt-tasks">{tasks}</div> : <>
    <p className="mt-lead">Muammo yoki savolingizni kerakli bölimga yozing: javob şu yerga keladi.</p>

    <label className="mt-search"><Search size={18} aria-hidden="true" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Qidiriş" aria-label="Murojaatlardan qidiriş" /></label>

    {hasInbox && <div className="mt-seg" role="tablist">
      {(['mine', 'inbox'] as Tab[]).map((id) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'is-on' : ''} onClick={() => setTab(id)}>
        {id === 'mine' ? 'Meniki' : 'Kelganlar'}{unreadIn(id) > 0 && <i>{unreadIn(id)}</i>}
      </button>)}
    </div>}

    {error && <Notice tone="error">{error}</Notice>}
    {!data && !error && <Loading />}
    {data && list.length === 0 && (query
      ? <Empty title="Topilmadi" text="Boşqa söz bilan qidirib köring." />
      : tab === 'mine'
        ? <div className="mt-empty"><b>Hali murojaat yöq</b><span>Oylik, jadval, ta'til yoki boşqa masala bölsa, yozing: mas'ul bölim körib javob beradi.</span>
          <button type="button" className="m-btn" onClick={() => setCreating(true)}><Plus size={18} /> Murojaat yoziş</button></div>
        : <Empty title="Kelgan murojaat yöq" />)}

    {list.length > 0 && <ul className="mt-list">
      {list.map((ticket) => {
        const last = lastPost(ticket);
        const who = tab === 'inbox' ? (ticket.isAnonymous && !ticket.authorName ? 'Anonim' : ticket.authorName) : data?.departments[ticket.department] ?? ticket.department;
        const isNew = unread(ticket, tab);
        return <li key={ticket.id}>
          <button type="button" className="mt-item" onClick={() => open(ticket, tab)}>
            <span className="mt-avatar" style={{ background: toneOf(who) }} aria-hidden="true">{initials(who)}</span>
            <span className="mt-item-main">
              <span className="mt-item-top"><b>{ticket.subject}</b><time>{listTime(ticket.updatedAt)}</time></span>
              <span className="mt-item-sub">{who}</span>
              <span className="mt-item-bottom">
                <span className="mt-preview">{last ? `${last.system ? '' : last.authorId === me?.id ? 'Siz: ' : ''}${last.text}` : ''}</span>
                {isNew ? <i className="mt-dot" aria-label="Yangi javob" /> : closed(ticket.status) ? <CheckCheck size={16} className="mt-done" aria-label={STATUS_LABEL[ticket.status]} /> : null}
              </span>
            </span>
          </button>
        </li>;
      })}
    </ul>}

    {legacyCount > 0 && onLegacy && <button type="button" className="mt-legacy" onClick={onLegacy}>Apellyatsiya va eski xabarlar <span>{legacyCount}</span></button>}
    </>}

    {creating && data && <NewTicketSheet data={data} onClose={() => setCreating(false)} onCreated={(ticket) => {
      setCreating(false); setTab('mine'); void load().then(() => setOpenId(ticket.id));
    }} />}
  </div>;
}

function NewTicketSheet({ data, onClose, onCreated }: { data: Data; onClose: () => void; onCreated: (ticket: Ticket) => void }) {
  const departments = (Object.keys(data.departments) as Department[]).filter((id) => !data.sendDepartments || data.sendDepartments.includes(id));
  const [department, setDepartment] = useState<Department | null>(null);
  const [subject, setSubject] = useState('');
  const [text, setText] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const canAnon = department ? data.anonymousDepartments.includes(department) : false;
  const ready = department && subject.trim().length >= 3 && text.trim().length >= 3;

  async function send() {
    if (!ready || !department) return;
    setBusy(true); setError('');
    try {
      const ticket = await createTicket({ department, subject: subject.trim(), text: text.trim(), anonymous: canAnon && anonymous });
      haptic.success();
      onCreated(ticket);
    } catch (cause) { setError(fail(cause, 'Yuborib bölmadi.')); } finally { setBusy(false); }
  }

  return <Sheet title="Yangi murojaat" subtitle={department ? data.departments[department] : 'Qaysi bölimga yozasiz?'} onClose={onClose}
    footer={<button type="button" className="m-btn is-block" disabled={!ready || busy} onClick={() => void send()}>{busy ? 'Yuborilmoqda…' : 'Yuboriş'}</button>}>
    <div className="mt-deps" role="radiogroup" aria-label="Bölim">
      {(department ? [department] : departments).map((id) => <button key={id} type="button" role="radio" aria-checked={department === id} className={department === id ? 'is-on' : ''}
        onClick={() => { haptic.tap(); setDepartment(department === id ? null : id); }}>
        <b>{data.departments[id]}{department === id && <em>Özgartiriş</em>}</b><span>{DEPARTMENT_HINT[id]}</span>
      </button>)}
    </div>
    {department && <>
      <input className="mt-input" value={subject} maxLength={160} onChange={(e) => setSubject(e.target.value)} placeholder="Mavzu: masalan, dekabr oyligi" aria-label="Mavzu" />
      <textarea className="m-field" value={text} maxLength={4000} rows={5} onChange={(e) => setText(e.target.value)} placeholder="Nima böldi? Sana, summa va boşqa tafsilotlarni yozing." aria-label="Murojaat matni" />
      {canAnon && <label className="mt-anon"><input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} /><span>Anonim yuboriş<small>Ismingizni faqat rahbariyat köradi</small></span></label>}
    </>}
    {error && <Notice tone="error">{error}</Notice>}
  </Sheet>;
}

function TicketChat({ ticket, side, departmentLabel, meId, onBack, onChange }: {
  ticket: Ticket; side: Tab; departmentLabel: string; meId: number; onBack: () => void; onChange: (ticket: Ticket) => void;
}) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  useNativeBack(true, onBack);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [ticket.posts.length]);
  useEffect(() => {
    const el = field.current; if (!el) return;
    el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [text]);

  const title = side === 'inbox' ? (ticket.isAnonymous && !ticket.authorName ? 'Anonim' : ticket.authorName) : departmentLabel;
  const isClosed = closed(ticket.status);

  async function run(job: () => Promise<Ticket>) {
    setBusy(true); setError('');
    try { onChange(await job()); haptic.tap(); } catch (cause) { setError(fail(cause, 'Bajarib bölmadi.')); } finally { setBusy(false); }
  }
  const send = () => { const value = text.trim(); if (!value || busy) return; setText(''); void run(() => postTicket(ticket.id, value)); };

  return <div className="mt-chat">
    <header className="mt-chat-head">
      <button type="button" className="mt-back" onClick={onBack} aria-label="Orqaga"><ChevronLeft size={26} /></button>
      <span className="mt-avatar sm" style={{ background: toneOf(title) }} aria-hidden="true">{initials(title)}</span>
      <div className="mt-chat-title"><b>{ticket.subject}</b><span>{title} · <em className={`st-${ticket.status}`}>{STATUS_LABEL[ticket.status]}</em></span></div>
    </header>

    <div className="mt-thread">
      {ticket.posts.map((post, index) => {
        const day = dayLabel(post.at);
        const prev = ticket.posts[index - 1];
        const showDay = !prev || dayLabel(prev.at) !== day;
        const mine = post.authorId === meId;
        const grouped = prev && !prev.system && !post.system && prev.authorId === post.authorId && !showDay;
        return <div key={post.id}>
          {showDay && <p className="mt-day"><span>{day}</span></p>}
          {post.system ? <p className="mt-sys"><span>{post.text}</span></p>
            : <div className={`mt-bubble ${mine ? 'is-mine' : ''} ${grouped ? 'is-grouped' : ''}`}>
              {!mine && !grouped && post.authorName && <b className="mt-author">{post.authorName}</b>}
              <span>{post.text}</span>
              <time>{clock(post.at)}</time>
            </div>}
        </div>;
      })}
      {ticket.resolution && <p className="mt-sys is-res"><span>Xulosa: {ticket.resolution}</span></p>}
      <div ref={end} />
    </div>

    {error && <div className="mt-chat-error"><Notice tone="error">{error}</Notice></div>}
    <footer className="mt-composer">
      {side === 'inbox' && !isClosed && <button type="button" className="mt-resolve" disabled={busy} onClick={() => void run(() => setTicketStatus(ticket.id, 'resolved'))}>Hal qilindi</button>}
      {isClosed && side === 'inbox' && <button type="button" className="mt-resolve" disabled={busy} onClick={() => void run(() => setTicketStatus(ticket.id, 'in_progress'))}>Qayta oçiş</button>}
      <div className="mt-compose-row">
        <textarea ref={field} rows={1} value={text} onChange={(e) => setText(e.target.value)} placeholder={isClosed ? 'Yozsangiz, murojaat qayta oçiladi' : 'Xabar yozing'} aria-label="Xabar" />
        <button type="button" className="mt-send" disabled={!text.trim() || busy} onClick={send} aria-label="Yuboriş"><ArrowUp size={20} /></button>
      </div>
    </footer>
  </div>;
}
