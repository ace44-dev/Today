import { useEffect, useRef, useState } from 'react';
import { hrTestFinish, hrTestStart, type HrTestKind, type HrTestResult, type HrTestStart } from './hrApi';
import { haptic } from '../mobile/telegramChrome';

/** To'liq ekranli test: bir savol bir ekranda, variantlar bosilganda belgilanadi, oxirida natija. */
/** `start` berilsa (yo'riqnoma imtihoni) test shu bilan boshlanadi; aks holda tur bo'yicha. */
export default function TestSheet({ token, kind, onClose, start, heading }: { token: string; kind: HrTestKind; onClose: () => void; start?: () => Promise<HrTestStart>; heading?: string }) {
  const [test, setTest] = useState<HrTestStart | null>(null);
  const [answers, setAnswers] = useState<Array<number | string | null>>([]);
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState<HrTestResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const sent = useRef(false);

  const begin = async () => {
    setBusy(true); setError('');
    try {
      const started = start ? await start() : await hrTestStart(token, kind);
      setTest(started); setAnswers(started.items.map(() => null)); setIndex(0);
      setLeft(started.durationMin ? Math.max(0, started.durationMin * 60 - started.elapsedSec) : null);
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };

  const finish = async () => {
    if (!test || sent.current) return;
    sent.current = true;
    setBusy(true); setError('');
    try { setResult(await hrTestFinish(token, test.id, answers)); haptic.tap(); }
    catch (err) { setError((err as Error).message); sent.current = false; } finally { setBusy(false); }
  };

  // Vaqt tugasa, javoblar shu holatda avtomatik yuboriladi.
  const finishRef = useRef(finish);
  useEffect(() => { finishRef.current = finish; });
  useEffect(() => {
    if (left === null || result) return;
    if (left <= 0) { void finishRef.current(); return; }
    const timer = setTimeout(() => setLeft((value) => (value === null ? null : value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [left, result]);

  const title = heading ?? (kind === 'assigned' || kind === 'guide' ? 'Imtihon' : kind === 'probation' ? 'Yakuniy test' : 'Davriy test');

  if (result) {
    return (
      <div className="hr-sheet done" role="dialog" aria-label="Test natijasi">
        <div className="hr-quiz-result">
          <p className="hr-quiz-kicker">{title}</p>
          {result.status === 'grading' ? (
            <>
              <p className="hr-quiz-score">Yuborildi</p>
              <p className="hr-quiz-line">{result.total - result.open} ta savoldan {result.correct} tasi to‘g‘ri. {result.open} ta yozma javobingiz tekşirilmoqda, yakuniy natija keyin ko‘rinadi.</p>
            </>
          ) : (
            <>
              <p className="hr-quiz-score">{result.percent}%</p>
              <p className="hr-quiz-line">{result.correct} / {result.total} to‘g‘ri</p>
            </>
          )}
          {result.level && <p className="hr-quiz-level">Daraja: <b>{result.level === 'A0' ? 'A1 dan past' : result.level}</b></p>}
          {result.status === 'done' && (
            <p className={`hr-quiz-verdict ${result.passed ? 'ok' : 'no'}`}>
              {result.passed ? 'Testdan o‘tdingiz' : `O‘tmadingiz (kerak: ${result.passPercent}%)`}
            </p>
          )}
          {result.mistakes.length > 0 && (
            <details className="hr-quiz-mistakes">
              <summary>Xatolar ({result.mistakes.length})</summary>
              <ul>
                {result.mistakes.map((m, i) => (
                  <li key={i}>
                    <b>{m.text}</b>
                    <span className="no">Sizning javobingiz: {m.yourAnswer ?? 'belgilanmagan'}</span>
                    <span className="ok">To‘g‘ri javob: {m.correctAnswer}</span>
                    {m.explanation && <em>{m.explanation}</em>}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
        <button className="hr-go in" onClick={onClose}>Yopiş</button>
      </div>
    );
  }

  if (!test) {
    return (
      <div className="hr-sheet done" role="dialog" aria-label={title}>
        <div className="hr-quiz-result">
          <p className="hr-quiz-kicker">{title}</p>
          <p className="hr-quiz-line">Savollar sizga tasodifiy tüşadi. Bir savol — bir ekran. Tayyor bölsangiz boşlang.</p>
          {error && <p className="hr-note" role="alert">{error}</p>}
        </div>
        <div className="hr-quiz-actions">
          <button className="hr-go in" onClick={begin} disabled={busy}>{busy ? 'Yuklanmoqda…' : 'Testni boşlaş'}</button>
          <button className="hr-quiz-ghost" onClick={onClose}>Keyinroq</button>
        </div>
      </div>
    );
  }

  const item = test.items[index];
  const last = index === test.items.length - 1;
  const picked = answers[index];
  const pick = (option: number) => { haptic.tap(); setAnswers((list) => list.map((a, i) => (i === index ? option : a))); };
  const write = (text: string) => setAnswers((list) => list.map((a, i) => (i === index ? text : a)));
  const isText = item.kind === 'short' || item.kind === 'open';
  /** Variantli savolda javob majburiy; yozma va qisqa savolni bo'sh qoldirish mumkin. */
  const answered = isText || picked !== null;

  return (
    <div className="hr-sheet light" role="dialog" aria-label={title}>
      <div className="hr-quiz-top">
        <span>{index + 1} / {test.items.length}</span>
        {left !== null && <span className={`hr-quiz-timer${left <= 60 ? ' low' : ''}`} role="timer" aria-label="Qolgan vaqt">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>}
        <div className="hr-quiz-bar" role="progressbar" aria-valuemin={0} aria-valuemax={test.items.length} aria-valuenow={index + 1}>
          <i style={{ width: `${((index + 1) / test.items.length) * 100}%` }} />
        </div>
      </div>
      <div className="hr-quiz-body">
        {item.level && <span className="hr-quiz-tag">{item.level}</span>}
        <h2 className="hr-quiz-q">{item.text}</h2>
        {item.imageUrl && <img className="hr-quiz-img" src={item.imageUrl} alt="" />}
        {item.kind === 'short' && (
          <input className="hr-quiz-text" value={typeof picked === 'string' ? picked : ''} onChange={(e) => write(e.target.value)} maxLength={300}
            placeholder="Javobingizni yozing" aria-label="Javob" autoComplete="off" />
        )}
        {item.kind === 'open' && (
          <textarea className="hr-quiz-text area" value={typeof picked === 'string' ? picked : ''} onChange={(e) => write(e.target.value)} maxLength={2000}
            placeholder="Javobingizni batafsil yozing" aria-label="Yozma javob" rows={8} />
        )}
        {!isText && (
          <div className="hr-quiz-options" role="radiogroup" aria-label="Variantlar">
            {item.options.map((option, i) => (
              <button key={i} role="radio" aria-checked={picked === i} className={`hr-quiz-opt${picked === i ? ' on' : ''}`} onClick={() => pick(i)}>
                <span>{String.fromCharCode(65 + i)}</span>{option}
              </button>
            ))}
          </div>
        )}
        {error && <p className="hr-note" role="alert">{error}</p>}
      </div>
      <div className="hr-quiz-nav">
        <button className="hr-quiz-ghost" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0}>Orqaga</button>
        {last
          ? <button className="hr-quiz-next" onClick={finish} disabled={busy || test.items.some((it, i) => it.kind === 'mcq' && answers[i] === null)}>{busy ? 'Yuborilmoqda…' : 'Yakunlaş'}</button>
          : <button className="hr-quiz-next" onClick={() => setIndex((i) => i + 1)} disabled={!answered}>Keyingisi</button>}
      </div>
    </div>
  );
}
