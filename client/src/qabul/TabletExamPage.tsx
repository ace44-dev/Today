import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, CheckCircle2, CircleAlert, Clock3, LoaderCircle, Monitor, RefreshCw, ShieldCheck, Tablet, Wifi, WifiOff } from 'lucide-react';
import { getTabletCurrent, getTabletTest, submitStudentTestResult, type TabletAssignment } from '../services/api';
import type { TestQuestion } from './testTypes';
import './tablet-exam.css';

type TabletSession = {
  studentId: string;
  subject: string;
  questions: TestQuestion[];
  answers: number[];
  questionIndex: number;
  started?: boolean;
};

type TestResult = { studentId: string; studentName: string; subject: string; score: number; total: number; level: number };
const TABLET_STORAGE_KEY = 'today_exam_tablet_number';
const SESSION_STORAGE_PREFIX = 'today_exam_session_v2_';

function readInitialTabletNumber(): number | null {
  const requested = Number(new URLSearchParams(window.location.search).get('tablet'));
  const stored = Number(window.localStorage.getItem(TABLET_STORAGE_KEY));
  const value = requested || stored;
  return Number.isInteger(value) && value >= 1 && value <= 5 ? value : null;
}

export default function TabletExamPage() {
  const [tabletNumber, setTabletNumber] = useState<number | null>(readInitialTabletNumber);
  const [online, setOnline] = useState(false);
  const [assignment, setAssignment] = useState<TabletAssignment | null>(null);
  const [session, setSession] = useState<TabletSession | null>(null);
  const [result, setResult] = useState<TestResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const finishingRef = useRef(false);
  const pollRequestRef = useRef(0);
  const resultRef = useRef<TestResult | null>(null);

  const poll = useCallback(async () => {
    if (!tabletNumber || finishingRef.current) return;
    const requestId = pollRequestRef.current + 1;
    pollRequestRef.current = requestId;
    try {
      const current = await getTabletCurrent(tabletNumber);
      if (requestId !== pollRequestRef.current) return;
      setOnline(true);
      setError('');
      if (current.assignment) {
        resultRef.current = null;
        setResult(null);
        setAssignment((old) => old?.id === current.assignment?.id ? old : current.assignment);
      } else if (!resultRef.current) {
        setAssignment(null);
        setSession(null);
      }
    } catch (cause) {
      if (requestId !== pollRequestRef.current) return;
      setOnline(false);
      setError(cause instanceof Error ? cause.message : 'Server bilan aloqa uzildi.');
    }
  }, [tabletNumber]);

  useEffect(() => {
    void poll();
    const timer = window.setInterval(() => void poll(), 2500);
    return () => window.clearInterval(timer);
  }, [poll]);

  useEffect(() => {
    if (!assignment || !tabletNumber) return;
    const storageKey = `${SESSION_STORAGE_PREFIX}${tabletNumber}`;
    const saved = window.localStorage.getItem(storageKey);
    if (saved) {
      try {
        const restored = JSON.parse(saved) as TabletSession;
        if (
          restored.studentId === assignment.id &&
          restored.subject === assignment.subject &&
          Array.isArray(restored.questions) &&
          restored.questions.length > 0
        ) {
          setSession({ ...restored, started: restored.started ?? true });
          return;
        }
      } catch {
        window.localStorage.removeItem(storageKey);
      }
    }
    let cancelled = false;
    void getTabletTest(tabletNumber)
      .then((test) => {
        if (cancelled) return;
        setSession({
          studentId: test.studentId,
          subject: test.subject,
          questions: test.questions,
          answers: [],
          questionIndex: 0,
          started: false,
        });
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setSession(null);
        setError(cause instanceof Error ? cause.message : 'Test savollarini yuklab bo‘lmadi.');
      });
    return () => {
      cancelled = true;
    };
  }, [assignment, tabletNumber]);

  useEffect(() => {
    if (session && tabletNumber) {
      window.localStorage.setItem(`${SESSION_STORAGE_PREFIX}${tabletNumber}`, JSON.stringify(session));
    }
  }, [session, tabletNumber]);

  function chooseTablet(number: number) {
    window.localStorage.setItem(TABLET_STORAGE_KEY, String(number));
    setTabletNumber(number);
  }

  function selectAnswer(answerIndex: number) {
    if (!session) return;
    setSession((current) => {
      if (!current) return current;
      const answers = [...current.answers];
      answers[current.questionIndex] = answerIndex;
      return { ...current, answers };
    });
  }

  async function startAssignedTest() {
    if (!tabletNumber || !session || saving) return;
    setSaving(true);
    setError('');
    try {
      // Examiner testni boshlaganda planshetga biriktiriladi; planshet polli
      // backendda assigned holatini in_progress holatiga o‘tkazadi.
      setSession((current) => current ? { ...current, started: true } : current);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Testni boshlash imkoni bo‘lmadi.');
    } finally {
      setSaving(false);
    }
  }

  async function finishTest() {
    if (!assignment || !session || saving || finishingRef.current) return;
    const answers = session.questions.map((_, index) => session.answers[index] ?? -1);
    if (answers.some((answer) => answer < 0)) return;
    finishingRef.current = true;
    pollRequestRef.current += 1;
    setSaving(true);
    setError('');
    try {
      const response = await submitStudentTestResult(assignment.id, {
        subject: assignment.subject,
        answers,
      });
      if (tabletNumber) window.localStorage.removeItem(`${SESSION_STORAGE_PREFIX}${tabletNumber}`);
      const finished: TestResult = {
        studentId: assignment.id,
        studentName: assignment.fullName,
        subject: assignment.subject,
        score: response.score,
        total: response.total,
        level: response.reached_level,
      };
      resultRef.current = finished;
      setResult(finished);
      setAssignment(null);
      setSession(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Test natijasini saqlab bo‘lmadi.');
    } finally {
      finishingRef.current = false;
      setSaving(false);
    }
  }

  function clearResult() {
    resultRef.current = null;
    setResult(null);
  }

  function continueTest() {
    if (!session || session.answers[session.questionIndex] === undefined) return;
    if (session.questionIndex === session.questions.length - 1) {
      void finishTest();
      return;
    }
    setSession({ ...session, questionIndex: session.questionIndex + 1 });
  }

  const question = session?.questions[session.questionIndex];
  const answeredCount = session?.answers.filter((answer) => answer !== undefined).length ?? 0;

  return (
    <main className="tablet-exam-shell">
      <div className="tablet-exam-orbit" aria-hidden="true" />
      <header className="tablet-exam-header"><div className="tablet-exam-brand"><span><Monitor size={19} /></span><div><small>TODAY TA’LIM · QABUL</small><strong>Daraja testi</strong></div></div>{tabletNumber && <div className={`tablet-connection ${online ? 'online' : ''}`}>{online ? <Wifi size={15} /> : <WifiOff size={15} />}{online ? 'Ulangan' : 'Ulanmoqda'} <i>·</i> Planshet {tabletNumber}</div>}</header>

      {!tabletNumber ? (
        <section className="tablet-setup-card"><span className="tablet-setup-icon"><Tablet size={25} /></span><span className="tablet-kicker">BIR MARTALIK SOZLASH</span><h1>Planshet raqamini tanlang</h1><p>Examiner boshlagan test, tanlangan planshetda avtomatik ochiladi.</p><div className="tablet-number-grid">{[1, 2, 3, 4, 5].map((number) => <button type="button" key={number} onClick={() => chooseTablet(number)}>Planshet <strong>{number}</strong></button>)}</div><small>Har bir qurilmada o‘ziga tegishli raqamni belgilang.</small></section>
      ) : result ? (
        <section className="tablet-result-card"><span className="tablet-result-icon"><CheckCircle2 size={30} /></span><span className="tablet-kicker">TEST YAKUNLANDI</span><h1>{result.studentName}</h1><p>{result.subject} · {result.level}-darajagacha yetdi</p><strong className="tablet-final-score">{result.score}<i> / {result.total}</i></strong><button type="button" onClick={clearResult}>Keyingi o‘quvchini kutish <Clock3 size={17} /></button></section>
      ) : assignment && session && !session.started ? (
        <section className="tablet-ready-card">
          <span className="tablet-wait-icon"><Tablet size={30} /></span>
          <span className="tablet-kicker">TEST TAYYOR</span>
          <h1>{assignment.fullName}</h1>
          <p>{assignment.subject} · {assignment.grade}</p>
          <p className="tablet-ready-instruction">Tayyor bo‘lsangiz, tugmani bosib testni boshlang.</p>
          <button type="button" onClick={() => void startAssignedTest()} disabled={saving}>
            {saving ? <LoaderCircle size={17} className="is-spinning" /> : null} Testni boshlash <span>→</span>
          </button>
          {error && <p className="tablet-error" role="alert">{error}</p>}
        </section>
      ) : assignment && session && question ? (
        <section className="tablet-quiz-card">
          <div className="tablet-quiz-top"><div><span className="tablet-kicker">{assignment.subject}</span><strong>{assignment.fullName}</strong><small>{assignment.grade}</small></div><span className="tablet-quiz-count">{session.questionIndex + 1}<i> / {session.questions.length}</i></span></div>
          <div className="tablet-quiz-progress"><span style={{ width: `${((session.questionIndex + 1) / session.questions.length) * 100}%` }} /></div>
          <div className="tablet-levels">{['Oson', 'O‘rta', 'Murakkab'].map((level, index) => <span key={level} className={Math.floor(session.questionIndex / 10) === index ? 'current' : Math.floor(session.questionIndex / 10) > index ? 'done' : ''}>{level}</span>)}</div>
          <h1>{question.prompt}</h1>
          <div className="tablet-answer-list">{question.choices.map((choice, index) => <button type="button" key={`${index}-${choice}`} className={session.answers[session.questionIndex] === index ? 'selected' : ''} onClick={() => selectAnswer(index)}><i>{String.fromCharCode(65 + index)}</i><span>{choice}</span>{session.answers[session.questionIndex] === index && <Check size={19} />}</button>)}</div>
          <footer className="tablet-quiz-footer"><span>{answeredCount} javob belgilandi</span><button type="button" onClick={continueTest} disabled={session.answers[session.questionIndex] === undefined || saving}>{saving ? <LoaderCircle size={17} className="is-spinning" /> : null}{session.questionIndex === session.questions.length - 1 ? 'Yakunlash' : 'Keyingi savol'} <span>→</span></button></footer>
          {error && <p className="tablet-error" role="alert"><CircleAlert size={16} />{error}</p>}
        </section>
      ) : (
        <section className="tablet-wait-card"><span className="tablet-wait-icon"><Tablet size={30} /></span><span className="tablet-kicker">TEST UCHUN TAYYOR · {String(tabletNumber).padStart(2, '0')}</span><h1>{assignment ? 'Test yuklanmoqda' : 'Test tayinlanishini kuting'}</h1><p>{assignment ? 'Savollar serverdan olinmoqda. Bir necha soniya kuting.' : 'Menejer o‘quvchini ro‘yxatga oladi. Examiner testni boshlashi bilan u shu planshetda avtomatik ochiladi.'}</p><div className="tablet-wait-status"><span className={`tablet-pulse ${online ? '' : 'offline'}`} /><strong>{online ? 'Examiner paneliga ulandi' : 'Server bilan aloqa tiklanmoqda'}</strong>{online ? <CheckCircle2 size={17} /> : <RefreshCw size={16} className="is-spinning" />}</div>{error && <p className="tablet-error" role="status">{error}</p>}<div className="tablet-wait-footer"><ShieldCheck size={16} /> O‘quvchi ma’lumotlari himoyalangan</div></section>
      )}
    </main>
  );
}
