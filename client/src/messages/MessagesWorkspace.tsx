import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Plus, Send, X } from 'lucide-react';
import { createThread, kindLabel, markSeen, postMessage, setThreadStatus, THREAD_KINDS, unreadCount, type ThreadKind, type ThreadSide } from './messagesStore';
import { useMessages } from './useMessages';
import './messages.css';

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

  const mine = useMemo(
    () => threads.filter((thread) => visibleKinds.includes(thread.kind) && (teacherId === undefined || thread.teacherId === teacherId))
      .filter((thread) => filter === 'all' || thread.kind === filter)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [threads, visibleKinds, teacherId, filter],
  );
  const active = mine.find((thread) => thread.id === activeId) ?? null;

  useEffect(() => { if (active) markSeen(active.id, side); }, [active, active?.messages.length, side]);

  const author = { side, name: viewerName, roleLabel: viewerRoleLabel };

  function send(event: FormEvent) {
    event.preventDefault();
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

  return <div className="msg-wrap">
    <aside className="msg-list">
      <div className="msg-list-head">
        {kindTabs.length > 1 && <div className="msg-tabs">
          <button type="button" className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>Barchasi</button>
          {kindTabs.map((kind) => <button key={kind.id} type="button" className={filter === kind.id ? 'active' : ''} onClick={() => setFilter(kind.id)}>{kind.label}</button>)}
        </div>}
        {creatableKinds.length > 0 && <button type="button" className="results-primary" onClick={() => { setCreateError(''); setCreating(true); }}><Plus size={16} /> Yangi murojaat</button>}
      </div>
      {mine.length === 0 ? <p className="results-empty">Suhbatlar yo‘q.</p> : <ul>
        {mine.map((thread) => {
          const unread = unreadCount(thread, side);
          return <li key={thread.id}><button type="button" className={`msg-item ${thread.id === activeId ? 'active' : ''}`} onClick={() => { setActiveId(thread.id); setError(''); }}>
            <span className="msg-item-top"><b>{thread.subject}</b>{unread > 0 && <i className="results-badge">{unread}</i>}</span>
            <small>{kindLabel(thread.kind)}{side === 'staff' ? ` · ${thread.teacherName}` : ''}{thread.status === 'closed' ? ' · yopilgan' : ''}</small>
            <small className="msg-preview">{thread.messages[thread.messages.length - 1]?.text}</small>
          </button></li>;
        })}
      </ul>}
    </aside>

    <section className="msg-thread">
      {!active ? <p className="results-empty">Suhbatni tanlang{creatableKinds.length > 0 ? ' yoki yangi murojaat oching' : ''}.</p> : <>
        <header className="msg-thread-head">
          <div><h2>{active.subject}</h2><small>{kindLabel(active.kind)} · {active.teacherName}{active.status === 'closed' ? ' · yopilgan' : ''}</small></div>
          {canClose && <button type="button" className="results-secondary" onClick={() => setThreadStatus(active.id, active.status === 'open' ? 'closed' : 'open')}>{active.status === 'open' ? 'Yopish' : 'Qayta ochish'}</button>}
        </header>
        <div className="msg-bubbles">
          {active.messages.map((message) => <div key={message.id} className={`msg-bubble ${message.side === side ? 'own' : ''}`}>
            <small>{message.authorName} · {message.authorRoleLabel} · {new Date(message.at).toLocaleString('uz-UZ')}</small>
            <p>{message.text}</p>
          </div>)}
        </div>
        {error && <p className="results-alert" role="alert">{error}</p>}
        <form className="msg-compose" onSubmit={send}>
          <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Xabar yozing…" />
          <button type="submit" className="results-primary"><Send size={16} /> Yuborish</button>
        </form>
      </>}
    </section>

    {creating && <div className="results-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setCreating(false); }}>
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
