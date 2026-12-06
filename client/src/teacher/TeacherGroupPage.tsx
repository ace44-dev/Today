import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CalendarDays, Check, ClipboardCheck, LoaderCircle, Save, Users } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import FileUpload from '../admin/FileUpload';
import { assetUrl } from '../services/siteApi';
import { getTeacherGroup, getTeacherJournal, getTeacherJournalRange, saveTeacherJournal, type JournalLessonSummary, type JournalRosterEntry } from '../services/teacherApi';
import { teacherRoute } from './teacherRoutes';
import TeacherLessonPlanPanel from './TeacherLessonPlanPanel';
import TeacherJournalPeriod from './TeacherJournalPeriod';
import './teacher-journal-ratings.css';

type GroupData = Awaited<ReturnType<typeof getTeacherGroup>>;
type ViewMode = 'day' | 'week' | 'month';
type JournalRow = JournalRosterEntry;

function localDate(date = new Date()) {
  const year = date.getFullYear(); const month = String(date.getMonth() + 1).padStart(2, '0'); const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function TeacherGroupPage() {
  const { groupId: rawGroupId } = useParams();
  const groupId = Number(rawGroupId);
  const [data, setData] = useState<GroupData | null>(null);
  const [lesson, setLesson] = useState<Awaited<ReturnType<typeof getTeacherJournal>>['lesson']>(null);
  const [rows, setRows] = useState<JournalRow[]>([]);
  const [periodLessons, setPeriodLessons] = useState<JournalLessonSummary[]>([]);
  const [periodLoading, setPeriodLoading] = useState(false);
  const [homework, setHomework] = useState('');
  const [material, setMaterial] = useState('');
  const [date, setDate] = useState(localDate());
  const [mode, setMode] = useState<ViewMode>('day');
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const [tab, setTab] = useState<'journal' | 'plans' | 'students'>(tabParam === 'students' || tabParam === 'plans' ? tabParam : 'journal');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setTab(tabParam === 'students' || tabParam === 'plans' ? tabParam : 'journal');
  }, [tabParam]);

  function selectTab(next: 'journal' | 'plans' | 'students') {
    setTab(next);
    setSearchParams({ tab: next }, { replace: true });
  }

  const loadJournal = useCallback(async (selectedDate: string) => {
    const journal = await getTeacherJournal(groupId, selectedDate);
    setLesson(journal.lesson);
    setRows(journal.students);
    setHomework(journal.lesson?.homework ?? '');
    setMaterial(journal.lesson?.materialUrl ?? '');
  }, [groupId]);

  useEffect(() => {
    if (!Number.isInteger(groupId) || groupId < 1) { setError('Guruh raqami noto‘g‘ri.'); setLoading(false); return; }
    Promise.all([getTeacherGroup(groupId), loadJournal(date)])
      .then(([group]) => setData(group))
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Guruhni yuklab bo‘lmadi.'))
      .finally(() => setLoading(false));
  }, [groupId, date, loadJournal]);

  const period = useMemo(() => {
    const anchor = new Date(`${date}T12:00:00`);
    const start = new Date(anchor);
    if (mode === 'week') start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    else if (mode === 'month') start.setDate(1);
    const end = new Date(start);
    if (mode === 'week') end.setDate(end.getDate() + 6);
    else if (mode === 'month') end.setMonth(end.getMonth() + 1, 0);
    const dateValue = (value: Date) => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
    return { from: dateValue(start), to: dateValue(end) };
  }, [date, mode]);

  useEffect(() => {
    if (mode === 'day') return;
    setPeriodLoading(true);
    getTeacherJournalRange(groupId, period.from, period.to)
      .then((result) => setPeriodLessons(result.lessons))
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Jurnal tarixini yuklab bo‘lmadi.'))
      .finally(() => setPeriodLoading(false));
  }, [groupId, mode, period.from, period.to]);

  function updateRow<K extends keyof JournalRow>(studentId: number, key: K, value: JournalRow[K]) {
    setRows((current) => current.map((row) => row.studentId === studentId ? { ...row, [key]: value } : row));
  }

  function updateAttendance(studentId: number, attendance: JournalRow['attendance']) {
    setRows((current) => current.map((row) => row.studentId === studentId ? {
      ...row,
      attendance,
      lessonGrade: attendance === 'absent' ? null : row.lessonGrade,
      conductGrade: attendance === 'absent' ? null : row.conductGrade,
    } : row));
  }

  async function saveJournal() {
    if (!lesson || !rows.length) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await saveTeacherJournal(groupId, {
        lesson_date: date,
        homework,
        materialUrl: material,
        materialName: material ? (material === lesson.materialUrl ? lesson.materialName : 'Dars materiali') : '',
        entries: rows.map((row) => ({
          student_id: row.studentId,
          lesson_grade: row.attendance === 'absent' ? null : row.lessonGrade,
          homework_grade: row.homeworkGrade,
          conduct_grade: row.attendance === 'absent' ? null : row.conductGrade,
          attendance: row.attendance,
          note: row.note,
        })),
      });
      setNotice('Davomat va uchala baho saqlandi.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Jurnalni saqlab bo‘lmadi.'); }
    finally { setSaving(false); }
  }

  const activeStudents = data?.students ?? [];

  if (loading) return <div className="teacher-loading">Guruh yuklanmoqda…</div>;
  if (!data) return <div className="teacher-alert" role="alert">{error || 'Guruh topilmadi.'}</div>;

  return <div className="teacher-group-page">
    <Link to={teacherRoute('/teacher/groups')} className="teacher-back-link"><ArrowLeft size={16} /> Guruhlarim</Link>
    <header className="teacher-group-heading"><div><span className="teacher-eyebrow">GURUH</span><h1>{data.group.name}</h1><p>{activeStudents.length} o‘quvchi · {data.group.schedule.map((slot) => `${['Du', 'Se', 'Cho', 'Pay', 'Ju', 'Sha', 'Ya'][slot.day_of_week - 1]} ${slot.start_time}`).join(' · ')}</p></div></header>
    <div className="teacher-tabs" role="tablist"><button className={tab === 'journal' ? 'active' : ''} onClick={() => selectTab('journal')}><ClipboardCheck size={16} /> Jurnal</button><button className={tab === 'plans' ? 'active' : ''} onClick={() => selectTab('plans')}><CalendarDays size={16} /> Dars rejasi</button><button className={tab === 'students' ? 'active' : ''} onClick={() => selectTab('students')}><Users size={16} /> O‘quvchilar <i>{activeStudents.length}</i></button></div>

    {tab === 'journal' ? <section className="teacher-journal-card">
      <div className="teacher-journal-toolbar"><div className="teacher-mode-switch">{(['day', 'week', 'month'] as const).map((item) => <button type="button" key={item} className={mode === item ? 'active' : ''} onClick={() => setMode(item)}>{item === 'day' ? 'Kunlik' : item === 'week' ? 'Haftalik' : 'Oylik'}</button>)}</div><label className="teacher-date-picker"><CalendarDays size={16} /><input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label></div>
      {mode !== 'day' ? <>{error && <p className="teacher-alert" role="alert">{error}</p>}<TeacherJournalPeriod lessons={periodLessons} loading={periodLoading} onOpenLesson={(selectedDate) => { setDate(selectedDate); setMode('day'); }} /></> : !lesson ? <div className="teacher-plan-required"><span><CalendarDays size={21} /></span><div><strong>Bu kun uchun dars rejasi yo‘q</strong><p>Dars mavzusini menejer rejalashtiradi. Reja kiritilgach, jurnalni to‘ldirishingiz mumkin.</p></div></div> : <>
        <div className="teacher-lesson-banner"><span>BUGUNGI MAVZU</span><strong>{lesson.topic}</strong></div>
        <div className="teacher-journal-legend"><span><i className="grade-dot low" /> 1–2: past</span><span><i className="grade-dot middle" /> 3: qoniqarli</span><span><i className="grade-dot good" /> 4–5: yaxshi</span><small>Har bir baho alohida saqlanadi</small></div>
        <div className="teacher-journal-table-wrap"><table className="teacher-journal-table teacher-journal-ratings"><thead><tr><th>O‘quvchi</th><th>Davomat</th><th>Dars bahosi</th><th>Uyga vazifa</th><th>Xulq bahosi</th><th>Izoh</th></tr></thead><tbody>{rows.map((row) => <tr key={row.studentId}><td><strong>{row.fullName}</strong><small>{row.grade}</small>{row.submissionFileUrl && <a href={assetUrl(row.submissionFileUrl)} target="_blank" rel="noreferrer"><small>Uy vazifasi fayli</small></a>}{row.submissionAnswer && <small title={row.submissionAnswer}>Javob topshirgan</small>}</td><td><select className={`attendance-select ${row.attendance}`} value={row.attendance} onChange={(event) => updateAttendance(row.studentId, event.target.value as JournalRow['attendance'])}><option value="present">Keldi</option><option value="late">Kechikdi</option><option value="absent">Kelmagan</option></select></td>{([['lessonGrade', 'Dars'], ['homeworkGrade', 'Uyga vazifa'], ['conductGrade', 'Xulq']] as const).map(([key, label]) => <td key={key}><div className="teacher-rating-cell"><span>{label}</span><div className="teacher-grade-picker">{[1, 2, 3, 4, 5].map((grade) => <button type="button" key={grade} disabled={row.attendance === 'absent' && key !== 'homeworkGrade'} aria-label={`${label}: ${grade} baho`} aria-pressed={row[key] === grade} className={`grade-${grade} ${row[key] === grade ? 'selected' : ''}`} onClick={() => updateRow(row.studentId, key, row[key] === grade ? null : grade)}>{grade}</button>)}</div></div></td>)}<td><input className="teacher-note-input" value={row.note} onChange={(event) => updateRow(row.studentId, 'note', event.target.value)} placeholder="Qisqa izoh" /></td></tr>)}</tbody></table></div>
        <label className="teacher-homework-field">Shu dars uchun uyga vazifa<textarea value={homework} onChange={(event) => setHomework(event.target.value)} maxLength={2000} placeholder="Vazifa va bajarish bo‘yicha izoh…" /></label>
        <div className="teacher-homework-field"><FileUpload kind="document" label="Dars materiali (PDF, o‘quvchilar ilovasida ko‘rinadi)" value={material} onChange={setMaterial} /></div>
        {error && <p className="teacher-alert" role="alert">{error}</p>}{notice && <p className="teacher-success" role="status"><Check size={15} /> {notice}</p>}
        <div className="teacher-save-row"><span>Kelmagan o‘quvchiga dars va xulq bahosi qo‘yilmaydi; uyga vazifa alohida baholanadi.</span><button type="button" onClick={() => void saveJournal()} disabled={saving || !rows.length}>{saving ? <LoaderCircle size={16} className="spin" /> : <Save size={16} />} {saving ? 'Saqlanmoqda…' : 'Jurnalni saqlash'}</button></div>
      </>}
    </section> : tab === 'plans' ? <TeacherLessonPlanPanel plans={data.lessonPlans} onOpenLesson={(selectedDate) => { setDate(selectedDate); setMode('day'); selectTab('journal'); }} /> : <section className="teacher-student-grid">{activeStudents.length ? activeStudents.map((student) => <Link to={teacherRoute(`/teacher/students/${student.id}`)} className="teacher-student-card" key={student.id}><span className="teacher-student-avatar">{student.fullName.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span><div><strong>{student.fullName}</strong><small>{student.grade} · {student.admissionLevel ? `Qabul: ${student.admissionLevel}` : 'Qabul darajasi kiritilmagan'}</small></div><span className="teacher-student-score">{student.averageGrade ?? '—'}<i>/5</i></span></Link>) : <div className="teacher-empty compact">Bu guruhda faol o‘quvchilar yo‘q.</div>}</section>}
  </div>;
}
