import { useCallback, useEffect, useState } from 'react';
import { Activity, ArrowUpRight, CheckCircle2, CircleAlert, Clock3, Monitor, Play, RefreshCw, Tablet, Users } from 'lucide-react';
import { getExaminerDashboard, startStudentTest, type ExaminerDashboardData, type ExaminerQueueStudent } from '../services/api';
import { ResultChips } from './studentUi';
import './examiner-panel.css';

const statusLabels = {
  waiting: 'Navbatda',
  assigned: 'Planshetga yuborildi',
  in_progress: 'Test davom etmoqda',
  completed: 'Yakunlangan',
} as const;

/** Hali test topshirilmagan fanlar. */
const untestedSubjects = (student: ExaminerQueueStudent) =>
  student.subjects.filter((name) => !student.testResults.some((result) => result.subject === name));

export default function ExaminerPanel() {
  const [dashboard, setDashboard] = useState<ExaminerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [subjects, setSubjects] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const data = await getExaminerDashboard();
      setDashboard(data);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Navbatni yuklab bo‘lmadi.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const interval = window.setInterval(() => void refresh(), 3000);
    return () => window.clearInterval(interval);
  }, [refresh]);

  async function beginExam(studentId: string) {
    const student = dashboard?.students.find((entry) => entry.id === studentId);
    const subject = subjects[studentId] ?? (student ? untestedSubjects(student)[0] ?? student.subjects[0] : undefined);
    if (!subject) return;
    setStartingId(studentId);
    setError('');
    setNotice('');
    try {
      const assignment = await startStudentTest(studentId, subject);
      setNotice(`Test ${assignment.tabletNumber}-planshetga yuborildi.`);
      await refresh(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Testni boshlash imkoni bo‘lmadi.');
      await refresh();
    } finally {
      setStartingId(null);
    }
  }

  const tablets = dashboard?.tablets ?? [];
  const students = dashboard?.students ?? [];
  // Navbatda: yangi o'quvchilar va hali boshqa fanlari qolgan, test topshirib bo'lganlar
  const waiting = students.filter((student) => student.status !== 'grouped' && (
    student.examStatus === 'waiting' || (student.examStatus === 'completed' && untestedSubjects(student).length > 0)
  ));
  const active = students.filter((student) => student.examStatus === 'assigned' || student.examStatus === 'in_progress');
  const completed = students.filter((student) => student.examStatus === 'completed');
  const onlineCount = tablets.filter((tablet) => tablet.online).length;
  const availableCount = tablets.filter((tablet) => tablet.online && !tablet.activeStudent).length;

  return (
    <main className="examiner-panel">
      <header className="examiner-header">
        <div>
          <span className="examiner-eyebrow">TODAY TA’LIM · IMTIHON MARKAZI</span>
          <h2>Examiner paneli</h2>
          <p>Bugungi navbatdagi o‘quvchini tanlang. Test birinchi bo‘sh onlayn planshetda ochiladi.</p>
        </div>
        <button className="examiner-refresh" type="button" onClick={() => void refresh(true)} disabled={refreshing}>
          <RefreshCw size={16} className={refreshing ? 'is-spinning' : ''} /> Yangilash
        </button>
      </header>

      <section className="examiner-stats" aria-label="Imtihon holati">
        <article><span className="examiner-stat-icon"><Users size={19} /></span><div><small>Bugun test navbatida</small><strong>{waiting.length}</strong></div></article>
        <article><span className="examiner-stat-icon active"><Activity size={19} /></span><div><small>Jarayonda</small><strong>{active.length}</strong></div></article>
        <article><span className="examiner-stat-icon tablets"><Tablet size={19} /></span><div><small>Bo‘sh planshetlar</small><strong>{availableCount}<i> / {onlineCount} onlayn</i></strong></div></article>
        <article><span className="examiner-stat-icon done"><CheckCircle2 size={19} /></span><div><small>Bugun yakunlangan</small><strong>{completed.length}</strong></div></article>
      </section>

      {(error || notice) && <div className={`examiner-message ${error ? 'error' : 'success'}`} role={error ? 'alert' : 'status'}>{error ? <CircleAlert size={17} /> : <CheckCircle2 size={17} />}{error || notice}</div>}

      <section className="tablet-board">
        <div className="examiner-section-heading"><div><h3>Planshetlar</h3><p>Planshet sahifasi ochiq bo‘lsa, holati onlayn ko‘rinadi.</p></div><span className="live-indicator"><i /> Jonli holat</span></div>
        <div className="tablet-grid">
          {Array.from({ length: 5 }, (_, index) => {
            const tabletNumber = index + 1;
            const tablet = tablets.find((entry) => entry.number === tabletNumber);
            return (
              <article className={`tablet-card ${tablet?.activeStudent ? 'busy' : ''}`} key={tabletNumber}>
                <span className={`tablet-online-dot ${tablet?.online ? 'online' : ''}`} />
                <Tablet size={21} />
                <div className="tablet-card-copy"><strong>Planshet {tabletNumber}</strong><small>{tablet?.activeStudent ? tablet.activeStudent.fullName : tablet?.online ? 'Bo‘sh · test kutmoqda' : 'Oflayn'}</small></div>
                <span className="tablet-card-status">{tablet?.activeStudent ? 'Band' : tablet?.online ? 'Tayyor' : 'Kutilmoqda'}</span>
              </article>
            );
          })}
        </div>
      </section>

      <section className="examiner-queue">
        <div className="examiner-section-heading"><div><h3>Bugungi test navbati</h3><p>Bugun ro‘yxatga olingan o‘quvchilar shu yerda paydo bo‘ladi.</p></div><span className="queue-count">{waiting.length} o‘quvchi</span></div>
        {loading ? <div className="examiner-empty"><RefreshCw className="is-spinning" size={21} /><span>Navbat yuklanmoqda…</span></div> : waiting.length === 0 ? (
          <div className="examiner-empty"><Clock3 size={23} /><strong>Navbat bo‘sh</strong><span>Bugun yangi ro‘yxatdan o‘tgan o‘quvchilar shu yerda ko‘rinadi.</span></div>
        ) : (
          <div className="examiner-table-wrap"><table className="examiner-table"><thead><tr><th>O‘quvchi</th><th>Sinf</th><th>Test fani</th><th>Navbatga qo‘shildi</th><th /></tr></thead><tbody>
            {waiting.map((student) => {
              const options = untestedSubjects(student).length ? untestedSubjects(student) : student.subjects;
              const subject = subjects[student.id] ?? options[0] ?? '';
              return <tr key={student.id}>
                <td><strong>{student.fullName}</strong><small>{student.phone}</small></td>
                <td>{student.grade}</td>
                <td><select value={subject} onChange={(event) => setSubjects((current) => ({ ...current, [student.id]: event.target.value }))} aria-label={`${student.fullName} uchun test fani`}>{options.map((option) => <option key={option} value={option}>{option}</option>)}</select></td>
                <td>{new Date(student.createdAt).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}</td>
                <td><button type="button" className="exam-start-button" onClick={() => void beginExam(student.id)} disabled={!availableCount || startingId === student.id || !subject} title={!availableCount ? 'Onlayn bo‘sh planshet yo‘q' : undefined}>{startingId === student.id ? <RefreshCw size={16} className="is-spinning" /> : <Play size={16} fill="currentColor" />} Boshlash <ArrowUpRight size={15} /></button></td>
              </tr>;
            })}
          </tbody></table></div>
        )}
      </section>

      {active.length > 0 && <section className="examiner-active-list"><div className="examiner-section-heading"><div><h3>Planshetdagi testlar</h3><p>Hozir davom etayotgan imtihonlar.</p></div></div><div className="active-exam-list">{active.map((student) => <article key={student.id}><span className="active-exam-icon"><Monitor size={18} /></span><div><strong>{student.fullName}</strong><small>{student.testSubject} · {student.tabletNumber}-planshet</small></div><span className={`exam-status-tag ${student.examStatus}`}>{statusLabels[student.examStatus]}</span></article>)}</div></section>}

      {completed.length > 0 && <section className="examiner-queue"><div className="examiner-section-heading"><div><h3>Bugungi natijalar</h3><p>Test topshirgan o‘quvchilar va erishgan darajalari.</p></div><span className="queue-count">{completed.length} o‘quvchi</span></div>
        <div className="examiner-table-wrap"><table className="examiner-table"><thead><tr><th>O‘quvchi</th><th>Sinf</th><th>Natijalar</th></tr></thead><tbody>
          {completed.map((student) => <tr key={student.id}><td><strong>{student.fullName}</strong><small>{student.phone}</small></td><td>{student.grade}</td><td><ResultChips results={student.testResults} /></td></tr>)}
        </tbody></table></div>
      </section>}
    </main>
  );
}
