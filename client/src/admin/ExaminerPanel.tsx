import { useCallback, useEffect, useState } from 'react';
import { Activity, ArrowUpRight, CheckCircle2, CircleAlert, Clock3, FileCheck2, Play, RefreshCw, Tablet as TabletIcon, Users, X } from 'lucide-react';
import { cancelStudentTest, getExamQueue, startStudentTest, type ExamQueueData, type ExaminerQueueStudent } from '../services/api';
import { CEFR_SUBJECTS, type CefrLevel, type ExamMode } from '../qabul/flowTypes';
import { assignTablet, releaseTablet, useTablets } from '../qabul/tabletApi';
import { DEFAULT_EXAM_OPTIONS, type ExamOptions } from '../examiner/useExamDesk';
import ExamOptionSelects from '../examiner/ExamOptionSelects';
import { ResultChips } from './studentUi';
import { PageHeader } from './ui';
import './examiner-panel.css';

/** Hali test topshirilmagan fanlar. */
const untestedSubjects = (student: ExaminerQueueStudent) =>
  student.subjects.filter((name) => !student.testResults.some((result) => result.subject === name));

/** Imtihon sahifasi: examiner va menejer uchun. Test tasodifiy bo'sh planshetda ochiladi. */
export default function ExaminerPanel() {
  const [queue, setQueue] = useState<ExamQueueData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [subjects, setSubjects] = useState<Record<string, string>>({});
  const [examOptions, setExamOptions] = useState<Record<string, ExamOptions>>({});
  const { tablets, refresh: refreshTablets } = useTablets();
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
    void refresh();
    const interval = window.setInterval(() => void refresh(), 5000);
    return () => window.clearInterval(interval);
  }, [refresh]);

  /** O'quvchi o'zini CEFR darajasida desa va fan ingliz tili bo'lsa — skill testi, aks holda oddiy daraja testi. */
  const modeFor = (student: ExaminerQueueStudent, subject: string): ExamMode =>
    student.claimedCefr && CEFR_SUBJECTS.includes(subject) ? 'cefr' : 'placement';

  async function beginExam(studentId: string) {
    const student = queue?.students.find((entry) => entry.id === studentId);
    const subject = subjects[studentId] ?? (student ? untestedSubjects(student)[0] ?? student.subjects[0] : undefined);
    if (!student || !subject) return;
    const mode = modeFor(student, subject);
    setBusyId(studentId);
    setError('');
    setNotice('');
    try {
      if (!tablets.some((tablet) => !tablet.assignment && tablet.online)) {
        setError('Bo‘sh planshet yo‘q. Planshet sahifasi ochiq va kutish rejimida ekanini tekshiring.');
        return;
      }
      const chosen = examOptions[studentId] ?? DEFAULT_EXAM_OPTIONS;
      if (mode === 'placement') await startStudentTest(studentId, subject, { timeLimitMin: chosen.time || undefined, minCorrect: chosen.min });
      let assigned: { tabletId: number };
      try {
        assigned = await assignTablet({ studentId, subject, mode, cefr: mode === 'cefr' ? (student.claimedCefr as CefrLevel | null) : null });
      } catch (cause) {
        if (mode === 'placement') await cancelStudentTest(studentId);
        setError(cause instanceof Error ? cause.message : 'Planshetni biriktirib bo‘lmadi.');
        return;
      } finally {
        await refreshTablets();
      }
      setNotice(`${student.fullName} uchun test ${assigned.tabletId}-planshetda boshlandi.`);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Testni boshlash imkoni bo‘lmadi.');
      await refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function cancelExam(student: ExaminerQueueStudent) {
    const job = tablets.find((tablet) => tablet.assignment?.studentId === student.id)?.assignment;
    if (job?.phase !== 'done' && !window.confirm(`${student.fullName} uchun davom etayotgan testni bekor qilasizmi? Belgilangan javoblar saqlanmaydi.`)) return;
    setBusyId(student.id);
    setError('');
    try {
      const onTablet = tablets.find((tablet) => tablet.assignment?.studentId === student.id);
      if (!onTablet || (onTablet.assignment?.mode === 'placement' && onTablet.assignment.phase === 'test')) await cancelStudentTest(student.id);
      if (onTablet) await releaseTablet(onTablet.id);
      await refreshTablets();
      try {
        window.localStorage.removeItem(`today_exam_session_v3_${student.id}`);
      } catch {
        /* e'tiborsiz */
      }
      setNotice('Test bekor qilindi, planshet bo‘shatildi, o‘quvchi navbatga qaytdi.');
      await refresh(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Testni bekor qilib bo‘lmadi.');
    } finally {
      setBusyId(null);
    }
  }

  const students = queue?.students ?? [];
  // Navbatda: yangi o'quvchilar va hali boshqa fanlari qolgan, test topshirib bo'lganlar
  const onTablet = new Set(tablets.flatMap((tablet) => (tablet.assignment ? [tablet.assignment.studentId] : [])));
  const waiting = students.filter((student) => student.status !== 'grouped' && !onTablet.has(student.id) && (
    student.examStatus === 'waiting' || (student.examStatus === 'completed' && untestedSubjects(student).length > 0)
  ));
  // Serverda jarayonda, lekin planshetga biriktirilmagan (eski) testlar
  const active = students.filter((student) => student.examStatus === 'in_progress' && !onTablet.has(student.id));
  const dayStart = new Date().setHours(0, 0, 0, 0);
  const completed = students.filter((student) => student.examStatus === 'completed' && (
    new Date(student.createdAt).getTime() >= dayStart || student.testResults.some((result) => result.completed_at && new Date(result.completed_at).getTime() >= dayStart)
  ));

  return (
    <main className="examiner-panel">
      <PageHeader
        icon={<FileCheck2 size={24} />}
        title="Imtihon"
        description="O‘quvchini tanlab «Testni boshlash» ni bosing. Test tasodifiy bo‘sh planshetda o‘zi ochiladi."
        actions={<button className="examiner-refresh" type="button" onClick={() => void refresh(true)} disabled={refreshing}><RefreshCw size={16} className={refreshing ? 'is-spinning' : ''} /> Yangilash</button>}
      />

      <section className="examiner-stats" aria-label="Imtihon holati">
        <article><span className="examiner-stat-icon"><Users size={19} /></span><div><small>Bugun test navbatida</small><strong>{waiting.length}</strong></div></article>
        <article><span className="examiner-stat-icon active"><Activity size={19} /></span><div><small>Jarayonda</small><strong>{active.length + onTablet.size}</strong></div></article>
        <article><span className="examiner-stat-icon done"><CheckCircle2 size={19} /></span><div><small>Bugun yakunlangan</small><strong>{completed.length}</strong></div></article>
      </section>

      {(error || notice) && <div className={`examiner-message ${error ? 'error' : 'success'}`} role={error ? 'alert' : 'status'}>{error ? <CircleAlert size={17} /> : <CheckCircle2 size={17} />}{error || notice}</div>}

      <section className="examiner-active-list">
        <div className="examiner-section-heading"><div><h3>Planshetlar</h3><p>Bo‘sh planshetlardan biri tasodifiy tanlanadi. Planshet sahifasi: <code>/tablet/1</code> … <code>/tablet/5</code>.</p></div></div>
        <div className="active-exam-list">
          {tablets.map((tablet) => {
            const online = tablet.online;
            const job = tablet.assignment;
            const student = job ? students.find((entry) => entry.id === job.studentId) : undefined;
            return <article key={tablet.id}>
              <span className="active-exam-icon"><TabletIcon size={18} /></span>
              <div>
                <strong>Planshet {tablet.id} · {job ? job.studentName : online ? 'kutmoqda' : 'o‘chiq'}</strong>
                <small>{job ? `${job.subject} · ${job.mode === 'cefr' ? `CEFR ${job.cefr}` : 'daraja testi'} · ${job.phase === 'test' ? 'test' : job.phase === 'psych' ? 'so‘rovnoma' : 'tugadi'}` : online ? 'Bo‘sh' : 'Planshet sahifasi ochilmagan'}</small>
              </div>
              {job && <div className="exam-row-actions"><button type="button" className="exam-cancel-button" onClick={() => void cancelExam(student ?? { id: job.studentId, fullName: job.studentName } as ExaminerQueueStudent)} disabled={busyId === job.studentId}><X size={14} /> {job.phase === 'done' ? 'Bo‘shatish' : 'Bekor qilish'}</button></div>}
            </article>;
          })}
        </div>
      </section>

      {active.length > 0 && <section className="examiner-active-list"><div className="examiner-section-heading"><div><h3>Planshetsiz davom etayotgan testlar</h3><p>Serverda «jarayonda» turib qolgan testlarni bekor qilib, o‘quvchini navbatga qaytaring.</p></div></div><div className="active-exam-list">{active.map((student) => <article key={student.id}><span className="active-exam-icon"><FileCheck2 size={18} /></span><div><strong>{student.fullName}</strong><small>{student.testSubject}</small></div><div className="exam-row-actions"><button type="button" className="exam-cancel-button" onClick={() => void cancelExam(student)} disabled={busyId === student.id}><X size={14} /> Bekor qilish</button></div></article>)}</div></section>}

      <section className="examiner-queue">
        <div className="examiner-section-heading"><div><h3>Bugungi test navbati</h3><p>Ro‘yxatdan o‘tgan o‘quvchilar shu yerda paydo bo‘ladi.</p></div><span className="queue-count">{waiting.length} o‘quvchi</span></div>
        {loading ? <div className="examiner-empty"><RefreshCw className="is-spinning" size={21} /><span>Navbat yuklanmoqda…</span></div> : waiting.length === 0 ? (
          <div className="examiner-empty"><Clock3 size={23} /><strong>Navbat bo‘sh</strong><span>Bugun yangi ro‘yxatdan o‘tgan o‘quvchilar shu yerda ko‘rinadi.</span></div>
        ) : (
          <div className="examiner-table-wrap"><table className="examiner-table"><thead><tr><th>O‘quvchi</th><th>Sinf</th><th>Test fani</th><th>Vaqt va shart</th><th>Ro‘yxatdan o‘tdi</th><th /></tr></thead><tbody>
            {waiting.map((student) => {
              const options = untestedSubjects(student).length ? untestedSubjects(student) : student.subjects;
              const subject = subjects[student.id] ?? options[0] ?? '';
              return <tr key={student.id}>
                <td><strong>{student.fullName}</strong><small>{student.phone}</small></td>
                <td>{student.grade}</td>
                <td><select value={subject} onChange={(event) => setSubjects((current) => ({ ...current, [student.id]: event.target.value }))} aria-label={`${student.fullName} uchun test fani`}>{options.map((option) => <option key={option} value={option}>{option}</option>)}</select>{modeFor(student, subject) === 'cefr' && <small>CEFR {student.claimedCefr} · skill testi</small>}</td>
                <td>{modeFor(student, subject) === 'cefr' ? <small>—</small> : <ExamOptionSelects value={examOptions[student.id] ?? DEFAULT_EXAM_OPTIONS} name={student.fullName} onChange={(patch) => setExamOptions((current) => ({ ...current, [student.id]: { ...(current[student.id] ?? DEFAULT_EXAM_OPTIONS), ...patch } }))} />}</td>
                <td>{new Date(student.createdAt).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}</td>
                <td><button type="button" className="exam-start-button" onClick={() => void beginExam(student.id)} disabled={busyId === student.id || !subject}>{busyId === student.id ? <RefreshCw size={16} className="is-spinning" /> : <Play size={16} fill="currentColor" />} Testni boshlash <ArrowUpRight size={15} /></button></td>
              </tr>;
            })}
          </tbody></table></div>
        )}
      </section>

      {completed.length > 0 && <section className="examiner-queue"><div className="examiner-section-heading"><div><h3>Bugungi natijalar</h3><p>Test topshirgan o‘quvchilar va erishgan darajalari. Guruhga biriktirishni menejer «O‘quvchilar» bo‘limida bajaradi.</p></div><span className="queue-count">{completed.length} o‘quvchi</span></div>
        <div className="examiner-table-wrap"><table className="examiner-table"><thead><tr><th>O‘quvchi</th><th>Sinf</th><th>Natijalar</th></tr></thead><tbody>
          {completed.map((student) => <tr key={student.id}><td><strong>{student.fullName}</strong><small>{student.phone}</small></td><td>{student.grade}</td><td><ResultChips results={student.testResults} />{student.psychSubmitted && <small>So‘rovnoma topshirgan</small>}{student.cefrOutcome && <small>CEFR {student.cefrOutcome.claimed}: {student.cefrOutcome.confirmed ? 'tasdiqlandi' : 'tasdiqlanmadi'} ({student.cefrOutcome.skills.map((skill) => `${skill.skill} ${skill.correct}/${skill.total}`).join(', ')})</small>}</td></tr>)}
        </tbody></table></div>
      </section>}
    </main>
  );
}
