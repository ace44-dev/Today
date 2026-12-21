import { useState } from 'react';
import { hrTestFinish, hrTestStart, type HrTestKind, type HrTestResult, type HrTestStart } from './hrApi';
import { haptic } from '../mobile/telegramChrome';

/** To'liq ekranli test: bir savol bir ekranda, variantlar bosilganda belgilanadi, oxirida natija. */
export default function TestSheet({ token, kind, onClose }: { token: string; kind: HrTestKind; onClose: () => void }) {
  const [test, setTest] = useState<HrTestStart | null>(null);
  const [answers, setAnswers] = useState<Array<number | null>>([]);
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState<HrTestResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const begin = async () => {
    setBusy(true); setError('');
    try {
      const started = await hrTestStart(token, kind);
      setTest(started); setAnswers(started.items.map(() => null)); setIndex(0);
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };

  const finish = async () => {
    if (!test) return;
    setBusy(true); setError('');
    try { setResult(await hrTestFinish(token, test.id, answers)); haptic.tap(); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };

  const title = kind === 'probation' ? 'Yakuniy test' : 'Davriy test';

  if (result) {
    return (
      <div className="hr-sheet done" role="dialog" aria-label="Test natijasi">
        <div className="hr-quiz-result">
          <p className="hr-quiz-kicker">{title}</p>
          <p className="hr-quiz-score">{result.percent}%</p>
          <p className="hr-quiz-line">{result.correct} / {result.total} to‘g‘ri</p>
          {result.level && <p className="hr-quiz-level">Daraja: <b>{result.level === 'A0' ? 'A1 dan past' : result.level}</b></p>}
          <p className={`hr-quiz-verdict ${result.passed ? 'ok' : 'no'}`}>
            {result.passed ? 'Testdan o‘tdingiz' : `O‘tmadingiz (kerak: ${result.passPercent}%)`}
          </p>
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

  return (
    <div className="hr-sheet light" role="dialog" aria-label={title}>
      <div className="hr-quiz-top">
        <span>{index + 1} / {test.items.length}</span>
        <div className="hr-quiz-bar" role="progressbar" aria-valuemin={0} aria-valuemax={test.items.length} aria-valuenow={index + 1}>
          <i style={{ width: `${((index + 1) / test.items.length) * 100}%` }} />
        </div>
      </div>
      <div className="hr-quiz-body">
        {item.level && <span className="hr-quiz-tag">{item.level}</span>}
        <h2 className="hr-quiz-q">{item.text}</h2>
        <div className="hr-quiz-options" role="radiogroup" aria-label="Variantlar">
          {item.options.map((option, i) => (
            <button key={i} role="radio" aria-checked={picked === i} className={`hr-quiz-opt${picked === i ? ' on' : ''}`} onClick={() => pick(i)}>
              <span>{String.fromCharCode(65 + i)}</span>{option}
            </button>
          ))}
        </div>
        {error && <p className="hr-note" role="alert">{error}</p>}
      </div>
      <div className="hr-quiz-nav">
        <button className="hr-quiz-ghost" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0}>Orqaga</button>
        {last
          ? <button className="hr-quiz-next" onClick={finish} disabled={busy || answers.some((a) => a === null)}>{busy ? 'Yuborilmoqda…' : 'Yakunlaş'}</button>
          : <button className="hr-quiz-next" onClick={() => setIndex((i) => i + 1)} disabled={picked === null}>Keyingisi</button>}
      </div>
    </div>
  );
}
