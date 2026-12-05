import { useEffect, useRef, useState } from 'react';
import { Check, CheckCircle2, CircleAlert, FileCheck2, LoaderCircle, X } from 'lucide-react';
import { getStudentTest, submitStudentTestResult, type ExamTest } from '../services/api';
import './exam-test.css';

type Session = {
  studentId: string;
  subject: string;
  answers: number[];
  questionIndex: number;
  started: boolean;
};

type Finished = { score: number; total: number; level: number };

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

  useEffect(() => {
    let cancelled = false;
    void getStudentTest(studentId)
      .then((loaded) => {
        if (cancelled) return;
        setTest(loaded);
        setSession(readSession(loaded));
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Test savollarini yuklab bo‘lmadi.');
      });
    return () => {
      cancelled = true;
    };
  }, [studentId]);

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
      setResult({ score: response.score, total: response.total, level: response.reached_level });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Test natijasini saqlab bo‘lmadi.');
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  }

  function next() {
    if (!test || !session || session.answers[session.questionIndex] === undefined) return;
    if (session.questionIndex === test.questions.length - 1) {
      void finishTest();
      return;
    }
    setSession({ ...session, questionIndex: session.questionIndex + 1 });
  }

  const question = test && session ? test.questions[session.questionIndex] : undefined;
  const answered = session ? session.answers.filter((answer) => answer !== undefined).length : 0;

  return (
    <main className="exam-run-shell" role="dialog" aria-modal="true" aria-label="Daraja testi">
      <div className="exam-run-orbit" aria-hidden="true" />
      <header className="exam-run-header">
        <div className="exam-run-brand"><span><FileCheck2 size={19} /></span><div><small>TODAY TA’LIM · QABUL</small><strong>Daraja testi</strong></div></div>
        {!result && <button type="button" className="exam-run-close" onClick={() => onClose(false)}><X size={15} /> Yopish</button>}
      </header>

      {result && test ? (
        <section className="exam-run-result-card">
          <span className="exam-run-result-icon"><CheckCircle2 size={30} /></span>
          <span className="exam-run-kicker">TEST YAKUNLANDI</span>
          <h1>{test.fullName}</h1>
          <p>{test.subject} · {result.level}-darajagacha yetdi</p>
          <strong className="exam-run-final-score">{result.score}<i> / {result.total}</i></strong>
          <button type="button" onClick={() => onClose(true)}>Natijani saqlab yopish</button>
        </section>
      ) : error && !test ? (
        <section className="exam-run-ready-card">
          <span className="exam-run-setup-icon"><CircleAlert size={28} /></span>
          <h1>Testni ochib bo‘lmadi</h1>
          <p>{error}</p>
          <div className="exam-run-ready-actions"><button type="button" onClick={() => onClose(false)}>Orqaga</button></div>
        </section>
      ) : !test || !session ? (
        <section className="exam-run-ready-card">
          <span className="exam-run-setup-icon"><LoaderCircle size={28} className="is-spinning" /></span>
          <h1>Test yuklanmoqda</h1>
          <p>Savollar serverdan olinmoqda. Bir necha soniya kuting.</p>
        </section>
      ) : !session.started ? (
        <section className="exam-run-ready-card">
          <span className="exam-run-setup-icon"><FileCheck2 size={28} /></span>
          <span className="exam-run-kicker">TEST TAYYOR</span>
          <h1>{test.fullName}</h1>
          <p>{test.subject}{test.grade ? ` · ${test.grade}` : ''} · {test.questions.length} ta savol</p>
          <p className="exam-run-ready-instruction">Qurilmani o‘quvchiga bering. Tayyor bo‘lsa, tugmani bosib testni boshlang.</p>
          <div className="exam-run-ready-actions">
            <button type="button" onClick={() => setSession({ ...session, started: true })}>Testni boshlash <span>→</span></button>
          </div>
        </section>
      ) : question ? (
        <section className="exam-run-quiz-card">
          <div className="exam-run-quiz-top">
            <div><span className="exam-run-kicker">{test.subject}</span><strong>{test.fullName}</strong><small>{test.grade}</small></div>
            <span className="exam-run-quiz-count">{session.questionIndex + 1}<i> / {test.questions.length}</i></span>
          </div>
          <div className="exam-run-quiz-progress"><span style={{ width: `${((session.questionIndex + 1) / test.questions.length) * 100}%` }} /></div>
          <div className="exam-run-levels">
            {['Oson', 'O‘rta', 'Murakkab', 'Oliy'].map((level, index) => (
              <span key={level} className={Math.floor(session.questionIndex / 10) === index ? 'current' : Math.floor(session.questionIndex / 10) > index ? 'done' : ''}>{level}</span>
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
              {session.questionIndex === test.questions.length - 1 ? 'Yakunlash' : 'Keyingi savol'} <span>→</span>
            </button>
          </footer>
          {error && <p className="exam-run-error" role="alert"><CircleAlert size={16} />{error}</p>}
        </section>
      ) : null}
    </main>
  );
}
