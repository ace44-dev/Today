import { useCallback, useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { Notice, Section, Sheet } from '../telegram/mobile/ui';
import { haptic } from '../telegram/mobile/telegramChrome';
import { getTopicTests, openTopicTest, submitTopicTest, type TopicTestOpen, type TopicTestResult, type TopicTestUnit } from './studentApi';

/**
 * O'quvchi: guruhda o'tilgan mavzular bo'yicha uy vazifasi testlari (3 daraja, ketma-ket ochiladi).
 * Har test bir marta ishlanadi. 3-darajada past natija bo'lsa ogohlantirish chiqadi.
 */
export default function StudentTopicTests() {
  const [units, setUnits] = useState<TopicTestUnit[] | null>(null);
  const [error, setError] = useState('');
  const [test, setTest] = useState<TopicTestOpen | null>(null);

  const load = useCallback(() => {
    getTopicTests().then((u) => { setUnits(u); setError(''); }).catch((e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const start = async (testId: number) => {
    try { setTest(await openTopicTest(testId)); } catch (e) { setError((e as Error).message); }
  };

  if (units && units.length === 0 && !error) return null;
  return (
    <Section title="Mavzu testlari">
      {error && <Notice tone="error">{error}</Notice>}
      {units?.map((unit) => (
        <div key={unit.unitId} className="st-tt-unit">
          <b>{unit.title}</b>
          <div className="st-tt-levels">
            {unit.levels.map((l) => {
              const label = `${l.level}-daraja`;
              if (l.done) {
                return <span key={l.testId} className={`st-tt-level ${l.passed ? 'ok' : 'bad'}`}>
                  {label}<small>{l.percent} %{!l.passed && l.fault === 'student' ? ' · ogohlantiriş' : !l.passed ? ' · qayta ötiladi' : ''}</small>
                </span>;
              }
              return <button key={l.testId} type="button" className="st-tt-level go" disabled={l.locked} onClick={() => { haptic.tap(); void start(l.testId); }}>
                {l.locked && <Lock size={13} aria-hidden="true" />}{label}<small>{l.locked ? 'avval oldingisi' : l.retry ? `qayta işlaş · oldingi ${l.percent} %` : `${l.questionCount} savol`}</small>
              </button>;
            })}
          </div>
        </div>
      ))}
      {test && <TestSheet test={test} onClose={() => { setTest(null); load(); }} />}
    </Section>
  );
}

function TestSheet({ test, onClose }: { test: TopicTestOpen; onClose: () => void }) {
  const [answers, setAnswers] = useState<Array<number | null>>(() => test.questions.map(() => null));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<TopicTestResult | null>(null);
  const unanswered = answers.filter((a) => a === null).length;

  const submit = async () => {
    setBusy(true); setError('');
    try { const r = await submitTopicTest(test.testId, answers); setResult(r); if (r.passed) haptic.success(); else haptic.error(); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  if (result) {
    return (
      <Sheet title={`${test.title} · ${test.level}-daraja`} onClose={onClose}
        footer={<button type="button" className="m-btn is-block" onClick={onClose}>Yopiş</button>}>
        <p className="st-tt-score">{result.percent} %<small>{result.correct} / {result.total} tögri · kerak {result.passPercent} %</small></p>
        {result.passed
          ? <Notice tone="success">Barakalla, test ötildi.</Notice>
          : result.fault === 'student'
            ? <Notice tone="error">Ogohlantiriş: bu mavzu ustida özingiz köproq işlang.</Notice>
            : <Notice>Natija past. Bu mavzuni support öqituvçi siz bilan qayta ötadi.</Notice>}
      </Sheet>
    );
  }
  return (
    <Sheet title={`${test.title} · ${test.level}-daraja`} subtitle={`${test.questions.length} savol · ötiş ${test.passPercent} %`} onClose={onClose}
      footer={<button type="button" className="m-btn is-block" disabled={busy || unanswered > 0} onClick={() => void submit()}>
        {busy ? 'Yuborilmoqda…' : unanswered ? `Yana ${unanswered} ta savol` : 'Topşiriş'}
      </button>}>
      {error && <Notice tone="error">{error}</Notice>}
      <ol className="st-tt-questions">
        {test.questions.map((q, i) => (
          <li key={i}>
            <p>{q.text}</p>
            <div role="radiogroup" aria-label={`${i + 1}-savol`}>
              {q.options.map((o, j) => (
                <button key={j} type="button" role="radio" aria-checked={answers[i] === j} className={answers[i] === j ? 'is-on' : ''}
                  onClick={() => setAnswers((a) => a.map((v, k) => (k === i ? j : v)))}>{o}</button>
              ))}
            </div>
          </li>
        ))}
      </ol>
    </Sheet>
  );
}
