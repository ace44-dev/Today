import { useCallback, useEffect, useState } from 'react';
import { Notice, Section, Sheet } from '../telegram/mobile/ui';
import { haptic } from '../telegram/mobile/telegramChrome';
import { getPendingFeedback, submitFeedback, type FeedbackAnswer, type FeedbackItem } from './studentApi';

const CHOICES: Array<{ value: FeedbackAnswer; label: string }> = [
  { value: 'no', label: "Yöq" },
  { value: 'yes', label: 'Ha' },
];
const KIND: Record<FeedbackItem['target'], string> = { lesson: "O'qituvçi", support: 'Support', manager: 'Menejer', accountant: 'Moliyaçi' };

/**
 * O'quvchi: kelgan dars (o'qituvchi), support mashg'uloti, oyiga bir marta guruh menejeri va moliyachisi haqida
 * qisqa so'rovnoma (coin bilan). Majburiy emas: xohlagan savoliga javob beradi, xohlamasa o'tkazib yuboradi.
 */
export default function StudentFeedback({ onCoins }: { onCoins?: () => void }) {
  const [data, setData] = useState<{ coin: number; items: FeedbackItem[] } | null>(null);
  const [open, setOpen] = useState<FeedbackItem | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => { getPendingFeedback().then((d) => { setData(d); setError(''); }).catch((e: Error) => setError(e.message)); }, []);
  useEffect(load, [load]);

  if (!error && (!data || data.items.length === 0)) return null;
  return (
    <Section title="Baho bering" aside={data && data.coin > 0 ? <small>har biri +{data.coin} coin</small> : undefined}>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="st-fb-list">
        {data?.items.map((item) => (
          <button key={`${item.target}:${item.refId}`} type="button" className="st-fb-item" onClick={() => { haptic.tap(); setOpen(item); }}>
            <span className="st-fb-kind">{KIND[item.target]}</span>
            <span className="st-fb-main"><b>{item.title}</b>{item.subjectName && <small>{item.subjectName}</small>}</span>
          </button>
        ))}
      </div>
      {open && <FeedbackSheet item={open} coin={data?.coin ?? 0} onClose={(done) => { setOpen(null); if (done) { load(); onCoins?.(); } }} />}
    </Section>
  );
}

function FeedbackSheet({ item, coin, onClose }: { item: FeedbackItem; coin: number; onClose: (done: boolean) => void }) {
  const [answers, setAnswers] = useState<Record<number, FeedbackAnswer>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<number | null>(null);
  const answered = Object.keys(answers).length;

  const send = async () => {
    setBusy(true); setError('');
    try { const r = await submitFeedback(item.target, item.refId, answers); setDone(r.coinsAwarded); haptic.success(); }
    catch (e) { setError((e as Error).message); haptic.error(); } finally { setBusy(false); }
  };

  if (done !== null) {
    return <Sheet title="Rahmat!" onClose={() => onClose(true)} footer={<button type="button" className="m-btn is-block" onClick={() => onClose(true)}>Yopiş</button>}>
      <Notice tone="success">Javobingiz saqlandi{done > 0 ? `, +${done} coin` : ''}. Uni faqat rahbariyat köradi.</Notice>
    </Sheet>;
  }
  return (
    <Sheet title={item.title} subtitle={item.subjectName ?? undefined} onClose={() => onClose(false)}
      footer={<button type="button" className="m-btn is-block" disabled={busy || answered === 0} onClick={() => void send()}>
        {busy ? 'Yuborilmoqda…' : answered === 0 ? 'Kamida bitta savolga javob bering' : `Yuboriş${coin > 0 ? ` · +${coin} coin` : ''}`}
      </button>}>
      {error && <Notice tone="error">{error}</Notice>}
      <p className="st-fb-hint">Javob beriş majburiy emas: xohlagan savolingizga javob bering.</p>
      {item.questions.map((q, i) => (
        <fieldset key={q.id} className="st-fb-q">
          <legend>{i + 1}. {q.text}</legend>
          <div className="st-fb-choices" role="radiogroup">
            {CHOICES.map((c) => (
              <button key={c.value} type="button" role="radio" aria-checked={answers[q.id] === c.value}
                className={`st-fb-choice ${answers[q.id] === c.value ? 'is-on' : ''} is-${c.value}`}
                onClick={() => { haptic.tap(); setAnswers((a) => ({ ...a, [q.id]: c.value })); }}>{c.label}</button>
            ))}
          </div>
        </fieldset>
      ))}
    </Sheet>
  );
}
