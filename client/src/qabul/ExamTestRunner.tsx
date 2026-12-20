import { useEffect, useRef, useState } from 'react';
import { Check, CheckCircle2, CircleAlert, Clock3, FileCheck2, LoaderCircle, X } from 'lucide-react';
import { beginStudentTest, checkStudentLevel, getStudentTest, submitStudentTestResult, type ExamTest } from '../services/api';
import './exam-test.css';

type Session = {
  studentId: string;
  subject: string;
  answers: number[];
  questionIndex: number;
  started: boolean;
};

type Finished = { score: number; total: number; level: number; ended: 'completed' | 'stopped' | 'time' };

/** Bosqichdagi eng ko'p savol (server `exam-scoring.ts` bilan bir xil); haqiqiy sonlar `test.levelSizes` da. */
const QUESTIONS_PER_LEVEL = 15;

/** Har bosqich qaysi savol raqamidan boshlanadi (0 dan); server yubormagan bo'lsa 15 tadan. */
function levelStarts(sizes: number[] | undefined, total: number): number[] {
  const list = sizes && sizes.length > 0 ? sizes : [0, 1, 2].map((level) => Math.max(0, Math.min(QUESTIONS_PER_LEVEL, total - level * QUESTIONS_PER_LEVEL)));
  const starts: number[] = [];
  let at = 0;
  for (const size of list) {
    starts.push(at);
    at += size;
  }
  return starts;
}

/** Savol raqami qaysi bosqichda (0 dan). */
function levelOf(starts: number[], index: number): number {
  let level = 0;
  starts.forEach((start, i) => {
    if (index >= start) level = i;
  });
  return level;
}
const LEVEL_LABELS = ['Oson', 'Örta', 'Murakkab'];

const clock = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

const SESSION_KEY = (studentId: string) => `today_exam_session_v3_${studentId}`;

function readSession(test: ExamTest): Session {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY(test.studentId));
    if (raw) {
      const saved = JSON.parse(raw) as Session;
      if (saved.studentId === test.studentId && saved.subject === test.subject && Array.isArray(saved.answers)) {
        return saved;
      }
    }
  } catch {
    /* saqlangan holat o'qilmadi — yangidan boshlanadi */
  }
  return { studentId: test.studentId, subject: test.subject, answers: [], questionIndex: 0, started: false };
}

/**
 * Test examiner yoki menejer kabinetida to'liq ekranda ochiladi: o'quvchi shu
 * qurilmada javob beradi. Savollarni va natijani server saqlaydi/tekshiradi.
 */
export default function ExamTestRunner({ studentId, onClose }: { studentId: string; onClose: (finished: boolean) => void }) {
  const [test, setTest] = useState<ExamTest | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [result, setResult] = useState<Finished | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const submittingRef = useRef(false);
  /** Taymer tugaydigan payt (ms); null — vaqt cheklanmagan yoki hali boshlanmagan. */
  const [deadline, setDeadline] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const testRef = useRef<ExamTest | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getStudentTest(studentId)
      .then((loaded) => {
        if (cancelled) return;
        const restored = readSession(loaded);
        setTest(loaded);
        setSession(restored);
        if (loaded.remainingSec !== null) setDeadline(Date.now() + loaded.remainingSec * 1000);
        else if (restored.started && loaded.timeLimitMin) {
          // Sahifa qayta yuklangan, taymer serverda hali boshlanmagan.
          void beginStudentTest(loaded.studentId).then((began) => {
            if (!cancelled && began.remainingSec !== null) setDeadline(Date.now() + began.remainingSec * 1000);
          }).catch(() => undefined);
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Test savollarini yuklab bölmadi.');
      });
    return () => {
      cancelled = true;
    };
  }, [studentId]);

  useEffect(() => {
    sessionRef.current = session;
    testRef.current = test;
  }, [session, test]);

  useEffect(() => {
    if (!session) return;
    try {
      window.localStorage.setItem(SESSION_KEY(session.studentId), JSON.stringify(session));
    } catch {
      /* saqlash shart emas */
    }
  }, [session]);

  function selectAnswer(answerIndex: number) {
    setSession((current) => {
      if (!current) return current;
      const answers = [...current.answers];
      answers[current.questionIndex] = answerIndex;
      return { ...current, answers };
    });
  }

  async function finishTest() {
    if (!test || !session || submittingRef.current) return;
    const answers = test.questions.map((_, index) => session.answers[index] ?? -1);
    if (answers.some((answer) => answer < 0)) return;
    submittingRef.current = true;
    setSaving(true);
    setError('');
    try {
      const response = await submitStudentTestResult(test.studentId, { subject: test.subject, answers });
      try {
        window.localStorage.removeItem(SESSION_KEY(test.studentId));
      } catch {
        /* e'tiborsiz */
      }
      setResult({ score: response.score, total: response.total, level: response.reached_level, ended: response.ended });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Test natijasini saqlab bölmadi.');
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  }

  /** Vaqt tugadi: belgilangan javoblar yuboriladi, qolganlari xato hisoblanadi. */
  async function finishByTime() {
    const currentTest = testRef.current;
    const currentSession = sessionRef.current;
    if (!currentTest || !currentSession || submittingRef.current) return;
    submittingRef.current = true;
    setSaving(true);
    setError('');
    try {
      const answers = currentTest.questions.map((_, index) => currentSession.answers[index] ?? -1);
      const response = await submitStudentTestResult(currentTest.studentId, { subject: currentTest.subject, answers });
      try {
        window.localStorage.removeItem(SESSION_KEY(currentTest.studentId));
      } catch {
        /* e'tiborsiz */
      }
      setResult({ score: response.score, total: response.total, level: response.reached_level, ended: response.ended });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Test natijasini saqlab bölmadi.');
      submittingRef.current = false;
    } finally {
      setSaving(false);
    }
  }

  async function startTest() {
    if (!test || !session) return;
    setError('');
    try {
      const began = await beginStudentTest(test.studentId);
      if (began.remainingSec !== null) setDeadline(Date.now() + began.remainingSec * 1000);
      setSession({ ...session, started: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Testni boşlab bölmadi.');
    }
  }

  /** Daraja tugadi: yetarli to'g'ri javob bo'lmasa server testni to'xtatadi. */
  async function checkLevelEnd(upToIndex: number, nextSession: Session) {
    if (!test) return;
    submittingRef.current = true;
    setSaving(true);
    setError('');
    try {
      const answers = test.questions.map((_, index) => (index <= upToIndex ? nextSession.answers[index] ?? -1 : -1)).slice(0, upToIndex + 1);
      const response = await checkStudentLevel(test.studentId, { subject: test.subject, answers });
      if (response.stopped) {
        try {
          window.localStorage.removeItem(SESSION_KEY(test.studentId));
        } catch {
          /* e'tiborsiz */
        }
        setResult({ score: response.result.score, total: response.result.total, level: response.result.reached_level, ended: response.result.ended });
      } else {
        setSession(nextSession);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Darajani tekşirib bölmadi.');
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  }

  useEffect(() => {
    if (deadline === null || result) return undefined;
    const tick = () => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left <= 0) void finishByTime();
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [deadline, result]);

  function next() {
    if (!test || !session || session.answers[session.questionIndex] === undefined) return;
    if (session.questionIndex === test.questions.length - 1) {
      void finishTest();
      return;
    }
    const nextSession = { ...session, questionIndex: session.questionIndex + 1 };
    if (levelStarts(test.levelSizes, test.questions.length).slice(1).includes(nextSession.questionIndex) && !submittingRef.current) {
      void checkLevelEnd(session.questionIndex, nextSession);
      return;
    }
    setSession(nextSession);
  }

  const question = test && session ? test.questions[session.questionIndex] : undefined;
  const answered = session ? session.answers.filter((answer) => answer !== undefined).length : 0;

  return (
    <main className="exam-run-shell" role="dialog" aria-modal="true" aria-label="Daraja testi">
      <div className="exam-run-orbit" aria-hidden="true" />
      <header className="exam-run-header">
        <div className="exam-run-brand"><span><FileCheck2 size={19} /></span><div><small>TODAY TA’LIM · QABUL</small><strong>Daraja testi</strong></div></div>
        {!result && <button type="button" className="exam-run-close" onClick={() => onClose(false)}><X size={15} /> Yopiş</button>}
      </header>

      {result && test ? (
        <section className="exam-run-result-card">
          <span className="exam-run-result-icon"><CheckCircle2 size={30} /></span>
          <span className="exam-run-kicker">{result.ended === 'completed' ? 'TEST YAKUNLANDI' : result.ended === 'time' ? 'VAQT TUGADI' : 'TEST TÖXTATILDI'}</span>
          <h1>{test.fullName}</h1>
          <p>{test.subject} · {result.level}-darajagaça yetdi</p>
          {result.ended === 'stopped' && <p className="exam-run-ready-instruction">Daraja uçun yetarli töğri javob berilmadi, şu sababli test töxtatildi.</p>}
          {result.ended === 'time' && <p className="exam-run-ready-instruction">Vaqt tugadi. Belgilangan javoblar hisoblandi.</p>}
          <strong className="exam-run-final-score">{result.score}<i> / {result.total}</i></strong>
          <button type="button" onClick={() => onClose(true)}>Natijani saqlab yopiş</button>
        </section>
      ) : error && !test ? (
        <section className="exam-run-ready-card">
          <span className="exam-run-setup-icon"><CircleAlert size={28} /></span>
          <h1>Testni oçib bölmadi</h1>
          <p>{error}</p>
          <div className="exam-run-ready-actions"><button type="button" onClick={() => onClose(false)}>Orqaga</button></div>
        </section>
      ) : !test || !session ? (
        <section className="exam-run-ready-card">
          <span className="exam-run-setup-icon"><LoaderCircle size={28} className="is-spinning" /></span>
          <h1>Test yuklanmoqda</h1>
          <p>Savollar serverdan olinmoqda. Bir neça soniya kuting.</p>
        </section>
      ) : !session.started ? (
        <section className="exam-run-ready-card">
          <span className="exam-run-setup-icon"><FileCheck2 size={28} /></span>
          <span className="exam-run-kicker">Test tayyor</span>
          <h1>{test.fullName}</h1>
          <p>{test.subject}{test.grade ? ` · ${test.grade}` : ''} · {test.questions.length} ta savol{test.timeLimitMin ? ` · ${test.timeLimitMin} daqiqa` : ''}</p>
          {test.minCorrect ? <p className="exam-run-ready-instruction">Har bosqichdagi savollarning kamida {Math.round((test.minCorrect / QUESTIONS_PER_LEVEL) * 100)}% iga töğri javob bering, aks holda test şu yerda töxtaydi.</p> : null}
          <p className="exam-run-ready-instruction">Qurilmani öquvçiga bering. Tayyor bölsa, tugmani bosib testni boşlang.</p>
          <div className="exam-run-ready-actions">
            <button type="button" onClick={() => void startTest()}>Testni boşlaş <span>→</span></button>
          </div>
        </section>
      ) : question ? (
        <section className="exam-run-quiz-card">
          <div className="exam-run-quiz-top">
            <div><span className="exam-run-kicker">{test.subject}</span><strong>{test.fullName}</strong><small>{test.grade}</small></div>
            {secondsLeft !== null && <span className={`exam-run-quiz-count ${secondsLeft <= 60 ? 'is-urgent' : ''}`} title="Qolgan vaqt"><Clock3 size={16} /> {clock(secondsLeft)}</span>}
            <span className="exam-run-quiz-count">{session.questionIndex + 1}<i> / {test.questions.length}</i></span>
          </div>
          <div className="exam-run-quiz-progress"><span style={{ width: `${((session.questionIndex + 1) / test.questions.length) * 100}%` }} /></div>
          <div className="exam-run-levels">
            {LEVEL_LABELS.map((level, index) => (
              <span key={level} className={levelOf(levelStarts(test.levelSizes, test.questions.length), session.questionIndex) === index ? 'current' : levelOf(levelStarts(test.levelSizes, test.questions.length), session.questionIndex) > index ? 'done' : ''}>{level}</span>
            ))}
          </div>
          <h1>{question.prompt}</h1>
          <div className="exam-run-answer-list">
            {question.choices.map((choice, index) => (
              <button type="button" key={`${index}-${choice}`} className={session.answers[session.questionIndex] === index ? 'selected' : ''} onClick={() => selectAnswer(index)}>
                <i>{String.fromCharCode(65 + index)}</i><span>{choice}</span>{session.answers[session.questionIndex] === index && <Check size={19} />}
              </button>
            ))}
          </div>
          <footer className="exam-run-quiz-footer">
            <span>{answered} javob belgilandi</span>
            <button type="button" onClick={next} disabled={session.answers[session.questionIndex] === undefined || saving}>
              {saving ? <LoaderCircle size={17} className="is-spinning" /> : null}
              {session.questionIndex === test.questions.length - 1 ? 'Yakunlaş' : 'Keyingi savol'} <span>→</span>
            </button>
          </footer>
          {error && <p className="exam-run-error" role="alert"><CircleAlert size={16} />{error}</p>}
        </section>
      ) : null}
    </main>
  );
}
