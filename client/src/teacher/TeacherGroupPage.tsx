import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CalendarDays, Check, ClipboardCheck, LoaderCircle, Save, Users } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { getTeacherGroup, getTeacherJournal, getTeacherJournalRange, saveTeacherJournal, type JournalLessonSummary, type JournalRosterEntry } from '../services/teacherApi';
import { teacherRoute } from './teacherRoutes';
import TeacherLessonPlanPanel from './TeacherLessonPlanPanel';
import TeacherJournalPeriod from './TeacherJournalPeriod';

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
  const [date, setDate] = useState(localDate());
  const [mode, setMode] = useState<ViewMode>('day');
  const [tab, setTab] = useState<'journal' | 'plans' | 'students'>('journal');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadJournal = useCallback(async (selectedDate: string) => {
    const journal = await getTeacherJournal(groupId, selectedDate);
    setLesson(journal.lesson);
    setRows(journal.students);
    setHomework(journal.lesson?.homework ?? '');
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

  async function saveJournal() {
    if (!lesson || !rows.length) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await saveTeacherJournal(groupId, {
        lesson_date: date,
        homework,
        entries: rows.map((row) => ({ student_id: row.studentId, grade: row.attendance === 'absent' ? null : row.lessonGrade ?? null, attendance: row.attendance, discipline: row.discipline, note: row.note })),
      });
      setNotice('Davomat, baholar, xulq va uyga vazifa saqlandi.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Jurnalni saqlab bo‘lmadi.'); }
    finally { setSaving(false); }
  }

  const activeStudents = data?.students ?? [];
  const participation = activeStudents.map((student) => ({ ...student, rate: student.journalCount ? student.attendedLessons / student.journalCount : 0 }));
  const mostActive = [...participation].filter((student) => student.journalCount).sort((a, b) => b.rate - a.rate)[0];
  const leastActive = [...participation].filter((student) => student.journalCount).sort((a, b) => a.rate - b.rate)[0];

  if (loading) return <div className="teacher-loading">Guruh yuklanmoqda…</div>;
  if (!data) return <div className="teacher-alert" role="alert">{error || 'Guruh topilmadi.'}</div>;

  return <div className="teacher-group-page">
    <Link to={teacherRoute('/teacher')} className="teacher-back-link"><ArrowLeft size={16} /> Guruhlarim</Link>
    <header className="teacher-group-heading"><div><span className="teacher-eyebrow">GURUH</span><h1>{data.group.name}</h1><p>{activeStudents.length} o‘quvchi · {data.group.schedule.map((slot) => `${['Du', 'Se', 'Cho', 'Pay', 'Ju', 'Sha', 'Ya'][slot.day_of_week - 1]} ${slot.start_time}`).join(' · ')}</p></div><div className="teacher-group-average"><small>Guruh o‘rtachasi</small><strong>{data.metrics.averageGrade ?? '—'}<i> / 5</i></strong></div></header>
    <section className="teacher-group-metrics"><article><small>Davomatdan qoldi</small><strong>{data.metrics.absentCount}</strong></article><article><small>Intizom holatlari</small><strong>{data.metrics.issueCount}</strong></article><article><small>Eng faol</small><strong>{mostActive?.fullName ?? '—'}</strong></article><article><small>E’tibor kerak</small><strong>{leastActive?.fullName ?? '—'}</strong></article></section>
    <div className="teacher-tabs" role="tablist"><button className={tab === 'journal' ? 'active' : ''} onClick={() => setTab('journal')}><ClipboardCheck size={16} /> Jurnal</button><button className={tab === 'plans' ? 'active' : ''} onClick={() => setTab('plans')}><CalendarDays size={16} /> Dars rejasi</button><button className={tab === 'students' ? 'active' : ''} onClick={() => setTab('students')}><Users size={16} /> O‘quvchilar <i>{activeStudents.length}</i></button></div>

    {tab === 'journal' ? <section className="teacher-journal-card">
      <div className="teacher-journal-toolbar"><div className="teacher-mode-switch">{(['day', 'week', 'month'] as const).map((item) => <button type="button" key={item} className={mode === item ? 'active' : ''} onClick={() => setMode(item)}>{item === 'day' ? 'Kunlik' : item === 'week' ? 'Haftalik' : 'Oylik'}</button>)}</div><label className="teacher-date-picker"><CalendarDays size={16} /><input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label></div>
      {mode !== 'day' ? <>{error && <p className="teacher-alert" role="alert">{error}</p>}<TeacherJournalPeriod lessons={periodLessons} loading={periodLoading} onOpenLesson={(selectedDate) => { setDate(selectedDate); setMode('day'); }} /></> : !lesson ? <div className="teacher-plan-required"><span><CalendarDays size={21} /></span><div><strong>Bu kun uchun dars rejasi yo‘q</strong><p>Dars mavzusini menejer rejalashtiradi. Reja kiritilgach, jurnalni to‘ldirishingiz mumkin.</p></div></div> : <>
        <div className="teacher-lesson-banner"><span>BUGUNGI MAVZU</span><strong>{lesson.topic}</strong></div>
        <div className="teacher-journal-table-wrap"><table className="teacher-journal-table"><thead><tr><th>O‘quvchi</th><th>Davomat</th><th>Baho</th><th>Darsdagi xulqi</th><th>Izoh</th></tr></thead><tbody>{rows.map((row) => <tr key={row.studentId}><td><strong>{row.fullName}</strong><small>{row.grade}</small></td><td><select className={`attendance-select ${row.attendance}`} value={row.attendance} onChange={(event) => updateRow(row.studentId, 'attendance', event.target.value as JournalRow['attendance'])}><option value="present">Keldi</option><option value="late">Kechikdi</option><option value="absent">Kelmagan</option></select></td><td><div className="teacher-grade-picker">{[1, 2, 3, 4, 5].map((grade) => <button type="button" key={grade} disabled={row.attendance === 'absent'} aria-label={`${grade} baho`} aria-pressed={row.lessonGrade === grade} className={`grade-${grade} ${row.lessonGrade === grade ? 'selected' : ''}`} onClick={() => updateRow(row.studentId, 'lessonGrade', grade)}>{grade}</button>)}</div></td><td><select className={`discipline-select ${row.discipline}`} value={row.discipline} onChange={(event) => updateRow(row.studentId, 'discipline', event.target.value as JournalRow['discipline'])}><option value="good">Yaxshi</option><option value="warning">Ogohlantirish</option><option value="issue">Muammo</option></select></td><td><input className="teacher-note-input" value={row.note} onChange={(event) => updateRow(row.studentId, 'note', event.target.value)} placeholder="Qisqa izoh" /></td></tr>)}</tbody></table></div>
        <label className="teacher-homework-field">Shu dars uchun uyga vazifa<textarea value={homework} onChange={(event) => setHomework(event.target.value)} maxLength={2000} placeholder="Vazifa va bajarish bo‘yicha izoh…" /></label>
        {error && <p className="teacher-alert" role="alert">{error}</p>}{notice && <p className="teacher-success" role="status"><Check size={15} /> {notice}</p>}
        <div className="teacher-save-row"><span>Davomat, baho va xulq dars bo‘yicha saqlanadi.</span><button type="button" onClick={() => void saveJournal()} disabled={saving || !rows.length}>{saving ? <LoaderCircle size={16} className="spin" /> : <Save size={16} />} {saving ? 'Saqlanmoqda…' : 'Jurnalni saqlash'}</button></div>
      </>}
    </section> : tab === 'plans' ? <TeacherLessonPlanPanel plans={data.lessonPlans} onOpenLesson={(selectedDate) => { setDate(selectedDate); setMode('day'); setTab('journal'); }} /> : <section className="teacher-student-grid">{activeStudents.length ? activeStudents.map((student) => <Link to={teacherRoute(`/teacher/students/${student.id}`)} className="teacher-student-card" key={student.id}><span className="teacher-student-avatar">{student.fullName.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span><div><strong>{student.fullName}</strong><small>{student.grade} · {student.admissionLevel ? `Qabul: ${student.admissionLevel}` : 'Qabul darajasi kiritilmagan'}</small></div><span className="teacher-student-score">{student.averageGrade ?? '—'}<i>/5</i></span></Link>) : <div className="teacher-empty compact">Bu guruhda faol o‘quvchilar yo‘q.</div>}</section>}
  </div>;
}
