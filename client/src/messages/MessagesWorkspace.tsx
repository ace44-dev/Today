import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Check, CheckCheck, Plus, Search, Send, X } from 'lucide-react';
import { createThread, DEMO_TEACHERS, kindLabel, markSeen, postMessage, seedDemoThreads, setThreadStatus, THREAD_KINDS, unreadCount, type Thread, type ThreadKind, type ThreadSide } from './messagesStore';
import { useMessages } from './useMessages';
import './messages.css';
import { ModalEffects } from '../admin/ui';

type Props = {
  side: ThreadSide;
  viewerName: string;
  viewerRoleLabel: string;
  /** Ko'rinadigan suhbat turlari. */
  visibleKinds: ThreadKind[];
  /** O'qituvchi yangi murojaat ochishi mumkin bo'lgan turlar (xodim uchun bo'sh). */
  creatableKinds?: ThreadKind[];
  /** O'qituvchi tomoni uchun: faqat shu o'qituvchining suhbatlari. */
  teacherId?: number;
  /** Xodim suhbatni yopishi mumkinmi. */
  canClose?: boolean;
};

export default function MessagesWorkspace({ side, viewerName, viewerRoleLabel, visibleKinds, creatableKinds = [], teacherId, canClose = false }: Props) {
  const { threads } = useMessages();
  const [filter, setFilter] = useState<ThreadKind | 'all'>('all');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ kind: creatableKinds[0] ?? 'general' as ThreadKind, subject: '', text: '' });
  const [createError, setCreateError] = useState('');
  const [search, setSearch] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  // Demo (mock) suhbatlar — chat haqiqiydek ko'rinishi uchun, bir marta yaratiladi.
  useEffect(() => { seedDemoThreads(side === 'teacher' ? [{ id: teacherId ?? 0, name: viewerName }] : DEMO_TEACHERS); }, [side, teacherId, viewerName]);

  const mine = useMemo(
    () => threads.filter((thread) => visibleKinds.includes(thread.kind) && (teacherId === undefined || thread.teacherId === teacherId))
      .filter((thread) => filter === 'all' || thread.kind === filter)
      .filter((thread) => !search.trim() || `${thread.subject} ${thread.teacherName}`.toLowerCase().includes(search.trim().toLowerCase()))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [threads, visibleKinds, teacherId, filter, search],
  );
  const active = mine.find((thread) => thread.id === activeId) ?? null;

  useEffect(() => { if (active) markSeen(active.id, side); }, [active, active?.messages.length, side]);

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [active?.id, active?.messages.length]);

  const author = { side, name: viewerName, roleLabel: viewerRoleLabel };

  function onKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send(); }
  }

  function send(event?: FormEvent) {
    event?.preventDefault();
    if (!active) return;
    const result = postMessage(active.id, author, text);
    if (!result.ok) { setError(result.error); return; }
    setText(''); setError('');
  }

  function create(event: FormEvent) {
    event.preventDefault();
    const result = createThread({ kind: draft.kind, subject: draft.subject, text: draft.text, teacherId: teacherId ?? 0, teacherName: viewerName, author });
    if (!result.ok) { setCreateError(result.error); return; }
    setCreating(false); setDraft({ kind: creatableKinds[0] ?? 'general', subject: '', text: '' }); setCreateError('');
    if (result.threadId) setActiveId(result.threadId);
  }

  const kindTabs = THREAD_KINDS.filter((kind) => visibleKinds.includes(kind.id));
  const peerName = (thread: Thread) => side === 'staff' ? thread.teacherName : thread.kind === 'legal' ? 'Yuridik bo‘lim' : 'Administratsiya';

  return <div className="msg-wrap">
    <aside className={`msg-list ${active ? 'has-active' : ''}`}>
      <div className="msg-list-head">
        <div className="msg-search"><Search size={15} /><input type="search" aria-label="Suhbatlarni qidirish" placeholder="Qidirish…" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        {kindTabs.length > 1 && <div className="msg-tabs">
          <button type="button" className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>Barchasi</button>
          {kindTabs.map((kind) => <button key={kind.id} type="button" className={filter === kind.id ? 'active' : ''} onClick={() => setFilter(kind.id)}>{kind.label}</button>)}
        </div>}
        {creatableKinds.length > 0 && <button type="button" className="results-primary" onClick={() => { setCreateError(''); setCreating(true); }}><Plus size={16} /> Yangi murojaat</button>}
      </div>
      {mine.length === 0 ? <p className="results-empty">Suhbatlar yo‘q.</p> : <ul>
        {mine.map((thread) => {
          const unread = unreadCount(thread, side);
          const last = thread.messages[thread.messages.length - 1];
          const name = peerName(thread);
          return <li key={thread.id}><button type="button" className={`msg-item ${thread.id === activeId ? 'active' : ''} ${unread > 0 ? 'has-unread' : ''}`} onClick={() => { setActiveId(thread.id); setError(''); }}>
            <Avatar name={name} kind={thread.kind} />
            <span className="msg-item-body">
              <span className="msg-item-top"><b>{name}</b><time className={unread > 0 ? 'unread' : ''}>{listTime(last?.at)}</time></span>
              <span className="msg-item-subject">{thread.subject}</span>
              <span className="msg-item-top">
                <small className="msg-preview" data-subject={thread.subject}>{last?.side === side ? 'Siz: ' : ''}{last?.text}</small>
                {unread > 0 && <i className="results-badge">{unread}</i>}
              </span>
              <small className="msg-kind">{kindLabel(thread.kind)}{thread.status === 'closed' ? ' · yopilgan' : ''}</small>
            </span>
          </button></li>;
        })}
      </ul>}
    </aside>

    <section className={`msg-thread ${active ? 'has-active' : ''}`}>
      {!active ? <p className="results-empty">Suhbatni tanlang{creatableKinds.length > 0 ? ' yoki yangi murojaat oching' : ''}.</p> : <>
        <header className="msg-thread-head">
          <button type="button" className="msg-back" aria-label="Orqaga" onClick={() => setActiveId(null)}>←</button>
          <Avatar name={peerName(active)} kind={active.kind} />
          <div className="msg-thread-title"><h2>{peerName(active)}</h2><small>{active.subject} · {kindLabel(active.kind)}{active.status === 'closed' ? ' · yopilgan' : ''}</small></div>
          {canClose && <button type="button" className="results-secondary" onClick={() => setThreadStatus(active.id, active.status === 'open' ? 'closed' : 'open')}>{active.status === 'open' ? 'Yopish' : 'Qayta ochish'}</button>}
        </header>
        <div className="msg-bubbles">
          {active.messages.map((message, index) => {
            const own = message.side === side;
            const prev = active.messages[index - 1];
            const newDay = !prev || dayKey(prev.at) !== dayKey(message.at);
            const peerSeen = message.side === 'teacher' ? active.staffSeenAt : active.teacherSeenAt;
            return <div key={message.id} className="msg-row">
              {newDay && <div className="msg-day"><span>{dayLabel(message.at)}</span></div>}
              <div className={`msg-bubble ${own ? 'own' : ''}`}>
                {!own && (!prev || prev.side !== message.side || newDay) && <small className="msg-author">{message.authorName} · {message.authorRoleLabel}</small>}
                <p>{message.text}</p>
                <span className="msg-meta">{clock(message.at)}{own && (peerSeen >= message.at ? <CheckCheck size={14} className="seen" aria-label="O‘qilgan" /> : <Check size={14} aria-label="Yuborilgan" />)}</span>
              </div>
            </div>;
          })}
          <div ref={endRef} />
        </div>
        {error && <p className="results-alert" role="alert">{error}</p>}
        <form className="msg-compose" onSubmit={send}>
          <textarea rows={1} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} placeholder="Xabar yozing… (Enter — yuborish)" aria-label="Xabar" />
          <button type="submit" className="results-primary msg-send" aria-label="Yuborish"><Send size={16} /></button>
        </form>
      </>}
    </section>

    {creating && <div className="results-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setCreating(false); }}>
      <ModalEffects onClose={() => setCreating(false)} />
      <form className="results-form results-modal" role="dialog" aria-modal="true" aria-labelledby="msg-new-title" onSubmit={create}>
        <div className="results-modal-head"><h2 id="msg-new-title">Yangi murojaat</h2><button type="button" className="results-close" aria-label="Yopish" onClick={() => setCreating(false)}><X size={18} /></button></div>
        {createError && <p className="results-alert" role="alert">{createError}</p>}
        <label>Kimga
          <select value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as ThreadKind })}>
            {creatableKinds.map((kind) => <option key={kind} value={kind}>{kind === 'legal' ? 'Yuridik bo‘lim' : 'Administratsiya'}</option>)}
          </select>
        </label>
        <label>Mavzu<input value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} required /></label>
        <label>Xabar<textarea rows={4} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} required /></label>
        <button type="submit" className="results-primary" style={{ marginTop: 12 }}>Yuborish</button>
      </form>
    </div>}
  </div>;
}

const AVATAR_COLORS = ['#2f6b57', '#3b6ea8', '#a85a3b', '#7a4fa0', '#b08a1e', '#3b8c93'];
function Avatar({ name, kind }: { name: string; kind?: string }) {
  const color = AVATAR_COLORS[[...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % AVATAR_COLORS.length];
  return <span className="msg-avatar" data-kind={kind} style={{ background: color }} aria-hidden="true">{name.trim().charAt(0).toUpperCase()}</span>;
}

const pad = (n: number) => String(n).padStart(2, '0');
const clock = (iso: string) => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const dayKey = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
const dayLabel = (iso: string) => {
  const now = new Date();
  if (dayKey(iso) === dayKey(now.toISOString())) return 'Bugun';
  if (dayKey(iso) === dayKey(new Date(now.getTime() - 86_400_000).toISOString())) return 'Kecha';
  const d = new Date(iso);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
};
const listTime = (iso?: string) => !iso ? '' : dayKey(iso) === dayKey(new Date().toISOString()) ? clock(iso) : dayLabel(iso) === 'Kecha' ? 'Kecha' : dayLabel(iso).slice(0, 5);
