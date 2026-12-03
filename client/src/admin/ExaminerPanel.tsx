import { useCallback, useEffect, useState } from 'react';
import { Activity, ArrowUpRight, CheckCircle2, CircleAlert, Clock3, FileCheck2, Play, RefreshCw, Users, X } from 'lucide-react';
import { cancelStudentTest, getExamQueue, startStudentTest, type ExamQueueData, type ExaminerQueueStudent } from '../services/api';
import ExamTestRunner from '../qabul/ExamTestRunner';
import { ResultChips } from './studentUi';
import './examiner-panel.css';

/** Hali test topshirilmagan fanlar. */
const untestedSubjects = (student: ExaminerQueueStudent) =>
  student.subjects.filter((name) => !student.testResults.some((result) => result.subject === name));

/** Imtihon sahifasi: examiner va menejer uchun. Test shu kabinetda ochiladi. */
export default function ExaminerPanel() {
  const [queue, setQueue] = useState<ExamQueueData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [subjects, setSubjects] = useState<Record<string, string>>({});
  const [runningId, setRunningId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      setQueue(await getExamQueue());
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Navbatni yuklab bo‘lmadi.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (runningId) return undefined;
    void refresh();
    const interval = window.setInterval(() => void refresh(), 5000);
    return () => window.clearInterval(interval);
  }, [refresh, runningId]);

  async function beginExam(studentId: string) {
    const student = queue?.students.find((entry) => entry.id === studentId);
    const subject = subjects[studentId] ?? (student ? untestedSubjects(student)[0] ?? student.subjects[0] : undefined);
    if (!subject) return;
    setBusyId(studentId);
    setError('');
    setNotice('');
    try {
      await startStudentTest(studentId, subject);
      setRunningId(studentId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Testni boshlash imkoni bo‘lmadi.');
      await refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function cancelExam(student: ExaminerQueueStudent) {
    if (!window.confirm(`${student.fullName} uchun davom etayotgan testni bekor qilasizmi? Belgilangan javoblar saqlanmaydi.`)) return;
    setBusyId(student.id);
    setError('');
    try {
      await cancelStudentTest(student.id);
      try {
        window.localStorage.removeItem(`today_exam_session_v3_${student.id}`);
      } catch {
        /* e'tiborsiz */
      }
      setNotice('Test bekor qilindi, o‘quvchi navbatga qaytdi.');
      await refresh(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Testni bekor qilib bo‘lmadi.');
    } finally {
      setBusyId(null);
    }
  }

  function closeRunner(finished: boolean) {
    setRunningId(null);
    if (finished) setNotice('Natija va daraja o‘quvchi ma’lumotlariga qo‘shildi. Endi menejer uni mos guruhga biriktirishi mumkin.');
    void refresh(true);
  }

  const students = queue?.students ?? [];
  // Navbatda: yangi o'quvchilar va hali boshqa fanlari qolgan, test topshirib bo'lganlar
  const waiting = students.filter((student) => student.status !== 'grouped' && (
    student.examStatus === 'waiting' || (student.examStatus === 'completed' && untestedSubjects(student).length > 0)
  ));
  const active = students.filter((student) => student.examStatus === 'in_progress');
  const completed = students.filter((student) => student.examStatus === 'completed');

  return (
    <main className="examiner-panel">
      {runningId && <ExamTestRunner studentId={runningId} onClose={closeRunner} />}

      <header className="examiner-header">
        <div>
          <span className="examiner-eyebrow">TODAY TA’LIM · IMTIHON MARKAZI</span>
          <h2>Imtihon</h2>
          <p>O‘quvchini tanlab «Testni boshlash» ni bosing. Test shu kabinetda ochiladi, o‘quvchi shu qurilmada javob beradi.</p>
        </div>
        <button className="examiner-refresh" type="button" onClick={() => void refresh(true)} disabled={refreshing}>
          <RefreshCw size={16} className={refreshing ? 'is-spinning' : ''} /> Yangilash
        </button>
      </header>

      <section className="examiner-stats" aria-label="Imtihon holati">
        <article><span className="examiner-stat-icon"><Users size={19} /></span><div><small>Bugun test navbatida</small><strong>{waiting.length}</strong></div></article>
        <article><span className="examiner-stat-icon active"><Activity size={19} /></span><div><small>Jarayonda</small><strong>{active.length}</strong></div></article>
        <article><span className="examiner-stat-icon done"><CheckCircle2 size={19} /></span><div><small>Bugun yakunlangan</small><strong>{completed.length}</strong></div></article>
      </section>

      {(error || notice) && <div className={`examiner-message ${error ? 'error' : 'success'}`} role={error ? 'alert' : 'status'}>{error ? <CircleAlert size={17} /> : <CheckCircle2 size={17} />}{error || notice}</div>}

      {active.length > 0 && <section className="examiner-active-list"><div className="examiner-section-heading"><div><h3>Davom etayotgan testlar</h3><p>Yopilgan yoki to‘xtab qolgan testni davom ettirish yoki bekor qilish mumkin.</p></div></div><div className="active-exam-list">{active.map((student) => <article key={student.id}><span className="active-exam-icon"><FileCheck2 size={18} /></span><div><strong>{student.fullName}</strong><small>{student.testSubject}</small></div><div className="exam-row-actions"><button type="button" className="exam-start-button" onClick={() => setRunningId(student.id)} disabled={busyId === student.id}><Play size={15} fill="currentColor" /> Davom ettirish</button><button type="button" className="exam-cancel-button" onClick={() => void cancelExam(student)} disabled={busyId === student.id}><X size={14} /> Bekor qilish</button></div></article>)}</div></section>}

      <section className="examiner-queue">
        <div className="examiner-section-heading"><div><h3>Bugungi test navbati</h3><p>Ro‘yxatdan o‘tgan o‘quvchilar shu yerda paydo bo‘ladi.</p></div><span className="queue-count">{waiting.length} o‘quvchi</span></div>
        {loading ? <div className="examiner-empty"><RefreshCw className="is-spinning" size={21} /><span>Navbat yuklanmoqda…</span></div> : waiting.length === 0 ? (
          <div className="examiner-empty"><Clock3 size={23} /><strong>Navbat bo‘sh</strong><span>Bugun yangi ro‘yxatdan o‘tgan o‘quvchilar shu yerda ko‘rinadi.</span></div>
        ) : (
          <div className="examiner-table-wrap"><table className="examiner-table"><thead><tr><th>O‘quvchi</th><th>Sinf</th><th>Test fani</th><th>Ro‘yxatdan o‘tdi</th><th /></tr></thead><tbody>
            {waiting.map((student) => {
              const options = untestedSubjects(student).length ? untestedSubjects(student) : student.subjects;
              const subject = subjects[student.id] ?? options[0] ?? '';
              return <tr key={student.id}>
                <td><strong>{student.fullName}</strong><small>{student.phone}</small></td>
                <td>{student.grade}</td>
                <td><select value={subject} onChange={(event) => setSubjects((current) => ({ ...current, [student.id]: event.target.value }))} aria-label={`${student.fullName} uchun test fani`}>{options.map((option) => <option key={option} value={option}>{option}</option>)}</select></td>
                <td>{new Date(student.createdAt).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}</td>
                <td><button type="button" className="exam-start-button" onClick={() => void beginExam(student.id)} disabled={busyId === student.id || !subject}>{busyId === student.id ? <RefreshCw size={16} className="is-spinning" /> : <Play size={16} fill="currentColor" />} Testni boshlash <ArrowUpRight size={15} /></button></td>
              </tr>;
            })}
          </tbody></table></div>
        )}
      </section>

      {completed.length > 0 && <section className="examiner-queue"><div className="examiner-section-heading"><div><h3>Bugungi natijalar</h3><p>Test topshirgan o‘quvchilar va erishgan darajalari. Guruhga biriktirishni menejer «O‘quvchilar» bo‘limida bajaradi.</p></div><span className="queue-count">{completed.length} o‘quvchi</span></div>
        <div className="examiner-table-wrap"><table className="examiner-table"><thead><tr><th>O‘quvchi</th><th>Sinf</th><th>Natijalar</th></tr></thead><tbody>
          {completed.map((student) => <tr key={student.id}><td><strong>{student.fullName}</strong><small>{student.phone}</small></td><td>{student.grade}</td><td><ResultChips results={student.testResults} /></td></tr>)}
        </tbody></table></div>
      </section>}
    </main>
  );
}
