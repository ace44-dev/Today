import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { MessageSquareText } from 'lucide-react';
import { Notice, Section, Sheet } from '../telegram/mobile/ui';
import { haptic } from '../telegram/mobile/telegramChrome';
import { getCommentPeople, sendComment, type CommentPerson } from './studentApi';

/** O'quvchi xohlagan payt o'qituvchisi, menejeri yoki moliyachisi haqida fikr yoki shikoyat yozadi. Xodim kartasida ko'rinadi. */
export default function StudentComment() {
  const [people, setPeople] = useState<CommentPerson[] | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { getCommentPeople().then(setPeople).catch(() => setPeople([])); }, []);
  if (!people || people.length === 0) return null;
  return (
    <Section title="Fikr bildiriş">
      <div className="st-settings">
        <button type="button" className="st-set-row" onClick={() => { haptic.tap(); setOpen(true); }}>
          <span className="st-set-ico is-bell"><MessageSquareText size={18} /></span>
          <span className="st-set-text"><b>Fikr yoki şikoyat yoziş</b><small>O‘qituvçi, menejer yoki moliyaçi haqida</small></span>
        </button>
      </div>
      {/* Profil ko'rinishi animatsiyali konteynerda: oyna to'g'ri ochilishi uchun ilova ildiziga chiqariladi. */}
      {open && createPortal(<CommentSheet people={people} onClose={() => setOpen(false)} />, document.querySelector('.m-app') ?? document.body)}
    </Section>
  );
}

function CommentSheet({ people, onClose }: { people: CommentPerson[]; onClose: () => void }) {
  const [who, setWho] = useState<number | null>(people.length === 1 ? people[0].userId : null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const ready = who !== null && text.trim().length > 0;

  const send = async () => {
    if (!ready) return;
    setBusy(true); setError('');
    try { await sendComment(who!, text); setDone(true); haptic.success(); }
    catch (e) { setError((e as Error).message); haptic.error(); } finally { setBusy(false); }
  };

  if (done) {
    return <Sheet title="Rahmat!" onClose={onClose} footer={<button type="button" className="m-btn is-block" onClick={onClose}>Yopiş</button>}>
      <Notice tone="success">Fikringiz yuborildi. Uni faqat rahbariyat köradi, ismingiz körsatilmaydi.</Notice>
    </Sheet>;
  }
  return (
    <Sheet title="Fikr bildiriş" subtitle="Ismingiz körsatilmaydi" onClose={onClose}
      footer={<button type="button" className="m-btn is-block" disabled={busy || !ready} onClick={() => void send()}>
        {busy ? 'Yuborilmoqda…' : who === null ? 'Kim haqida ekanini tanlang' : !text.trim() ? 'Fikringizni yozing' : 'Yuboriş'}
      </button>}>
      {error && <Notice tone="error">{error}</Notice>}
      <fieldset className="st-fb-q">
        <legend>Kim haqida?</legend>
        <div className="st-cm-people" role="radiogroup">
          {people.map((p) => (
            <button key={p.userId} type="button" role="radio" aria-checked={who === p.userId}
              className={`st-cm-person ${who === p.userId ? 'is-on' : ''}`} onClick={() => { haptic.tap(); setWho(p.userId); }}>
              <b>{p.name}</b><small>{p.role}</small>
            </button>
          ))}
        </div>
      </fieldset>
      <label className="st-fb-comment">
        <span>Fikringiz</span>
        <textarea className="m-field" rows={4} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)}
          placeholder="Nima yoqdi yoki yoqmadi, nimani yaxşilaş kerak?" />
      </label>
    </Sheet>
  );
}
