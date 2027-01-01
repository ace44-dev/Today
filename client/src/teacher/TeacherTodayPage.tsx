import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ClipboardCheck, Clock, DoorOpen, Loader2, TriangleAlert, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  getTeacherDashboard,
  getTodayLessons,
  type TodayLessonItem,
  getTeacherJournal,
  saveTeacherJournal,
  type JournalRosterEntry,
  type TeacherDashboardData,
  type TeacherGroup,
  type TeacherScheduleSlot,
} from '../services/teacherApi';
import { getAdminUser } from '../services/auth';
import { teacherRoute } from './teacherRoutes';
import LessonSession from './LessonSession';
import PhoneMarkButton from './PhoneMarkButton';
import './tp.css';

type Attendance = JournalRosterEntry['attendance'];
type LessonStatus = 'done' | 'live' | 'next';
type TodayLesson = { key: string; group: TeacherGroup; slot: TeacherScheduleSlot; status: LessonStatus };

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const WEEKDAYS = ['Yakşanba', 'Duşanba', 'Seşanba', 'Çorşanba', 'Payşanba', 'Juma', 'Şanba'];
const STATUS_LABEL: Record<LessonStatus, string> = { done: 'Tugadi', live: 'Davom etmoqda', next: 'Hali boşlanmagan' };
const ATTENDANCE: Array<{ value: Attendance; label: string }> = [
  { value: 'present', label: 'Keldi' },
  { value: 'late', label: 'Keçikdi' },
  { value: 'absent', label: 'Kelmadi' },
];
const GRADES = [1, 2, 3, 4, 5];
const MARKED_KEY = 'teacher_today_marked';

const pad = (value: number) => String(value).padStart(2, '0');
const isoOf = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
function readMarked(dateISO: string): string[] {
  try {
    const stored = JSON.parse(localStorage.getItem(MARKED_KEY) ?? '{}') as { date?: string; keys?: string[] };
    return stored.date === dateISO ? stored.keys ?? [] : [];
  } catch { return []; }
}
const greeting = (hour: number) => (hour < 12 ? 'Xayrli tong' : hour < 18 ? 'Xayrli kun' : 'Xayrli keç');

export default function TeacherTodayPage() {
  const [data, setData] = useState<TeacherDashboardData | null>(null);
  const [error, setError] = useState('');
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const dateISO = isoOf(now);
  const [marked, setMarked] = useState<string[]>(() => readMarked(isoOf(new Date())));
  const [sessions, setSessions] = useState<TodayLessonItem[]>([]);
  const loadSessions = () => { getTodayLessons().then((r) => setSessions(r.lessons)).catch(() => undefined); };

  useEffect(() => {
    getTeacherDashboard().then(setData).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Ma’lumotlarni yuklab bölmadi.'));
    loadSessions();
    const timer = window.setInterval(() => { setNow(new Date()); loadSessions(); }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const user = getAdminUser();
  const firstName = (user?.fullName ?? data?.teacher.fullName ?? 'Öqituvçi').trim().split(/\s+/)[0];
  const dayNumber = now.getDay() === 0 ? 7 : now.getDay();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const lessons = useMemo<TodayLesson[]>(() => {
    if (!data) return [];
    return data.groups
      .flatMap((group) => group.schedule.filter((slot) => slot.day_of_week === dayNumber).map((slot) => ({ group, slot })))
      .sort((a, b) => a.slot.start_time.localeCompare(b.slot.start_time))
      .map(({ group, slot }) => {
        const start = minutesOf(slot.start_time);
        const end = minutesOf(slot.end_time);
        const status: LessonStatus = nowMinutes >= end ? 'done' : nowMinutes >= start ? 'live' : 'next';
        return { key: `${group.id}-${slot.start_time}`, group, slot, status };
      });
  }, [data, dayNumber, nowMinutes]);

  function markLesson(key: string) {
    setMarked((current) => {
      const next = current.includes(key) ? current : [...current, key];
      localStorage.setItem(MARKED_KEY, JSON.stringify({ date: dateISO, keys: next }));
      return next;
    });
  }
  return <div className="tp-page">
    <header className="tp-head">
      <div>
        <h1>{greeting(now.getHours())}, {firstName}</h1>
        <p>{WEEKDAYS[now.getDay()]}, {now.getDate()} {MONTHS[now.getMonth()]}</p>
      </div>
    </header>

    {error && <p className="tp-alert" role="alert">{error}</p>}

    <section className="tp-card">
      <div className="tp-card-head">
        <h2>Bugungi darslar</h2>
        <Link to={teacherRoute('/teacher/schedule')} className="tp-link">Haftalik jadval</Link>
      </div>

      {!data && !error && <div className="tp-skeleton-list" aria-busy="true"><i /><i /><i /></div>}

      {data && !lessons.length && <div className="tp-empty">
        <ClipboardCheck size={22} />
        <b>Bugun dars yöq</b>
        <span>Dam oling yoki jurnal va reja ustida işlang.</span>
      </div>}

      <ul className="tp-lessons">
        {lessons.map((lesson) => <LessonRow key={lesson.key} lesson={lesson} open={openKey === lesson.key} marked={marked.includes(lesson.key)} session={sessions.find((x) => x.groupId === lesson.group.id && x.startTime === lesson.slot.start_time.slice(0, 5))} onSession={loadSessions} onToggle={() => setOpenKey(openKey === lesson.key ? null : lesson.key)} onSaved={() => markLesson(lesson.key)} dateISO={dateISO} />)}
      </ul>
    </section>
  </div>;
}

function LessonRow({ lesson, open, marked, onToggle, onSaved, dateISO, session, onSession }: { lesson: TodayLesson; open: boolean; marked: boolean; onToggle: () => void; onSaved: () => void; dateISO: string; session?: TodayLessonItem; onSession: () => void }) {
  const { group, slot, status } = lesson;
  return <li data-lesson={lesson.key} className={`tp-lesson is-${status} ${open ? 'is-open' : ''}`}>
    <div className="tp-lesson-row">
      <div className="tp-lesson-time"><b>{slot.start_time.slice(0, 5)}</b><span>{slot.end_time.slice(0, 5)}</span></div>
      <div className="tp-lesson-info">
        <strong>{group.name}</strong>
        <small>
          <span><Users size={13} /> {group.studentCount}</span>
          {group.roomName && <span><DoorOpen size={13} /> {group.roomName}</span>}
          <span><Clock size={13} /> {STATUS_LABEL[status]}</span>
        </small>
      </div>
      <div className="tp-lesson-tags">
        <span className={`tp-chip is-${status}`}>{STATUS_LABEL[status]}</span>
        {status !== 'next' && (marked
          ? <span className="tp-chip is-marked"><Check size={12} /> Davomat belgilandi</span>
          : <span className={`tp-chip ${status === 'done' ? 'is-missing' : 'is-wait'}`}>{status === 'done' && <TriangleAlert size={12} />} Davomat belgilanmagan</span>)}
      </div>
      <button type="button" className={status === 'next' || marked ? 'tp-btn' : 'tp-btn is-primary'} aria-expanded={open} onClick={onToggle}>
        Davomat va baho <ChevronDown size={15} className="tp-caret" />
      </button>
    </div>
    {session && <LessonSession item={session} onChange={onSession} />}
    {open && <QuickJournal groupId={group.id} dateISO={dateISO} onSaved={onSaved} />}
  </li>;
}

function QuickJournal({ groupId, dateISO, onSaved }: { groupId: number; dateISO: string; onSaved: () => void }) {
  const [rows, setRows] = useState<JournalRosterEntry[] | null>(null);
  const [lesson, setLesson] = useState<{ id: number; topic: string; homework: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let alive = true;
    getTeacherJournal(groupId, dateISO)
      .then((journal) => { if (alive) { setRows(journal.students); setLesson(journal.lesson); } })
      .catch((cause: unknown) => { if (alive) setError(cause instanceof Error ? cause.message : 'Jurnalni yuklab bölmadi.'); });
    return () => { alive = false; };
  }, [groupId, dateISO]);

  function patch(studentId: number, change: Partial<JournalRosterEntry>) {
    setSaved(false);
    setRows((current) => current?.map((row) => (row.studentId === studentId ? { ...row, ...change } : row)) ?? current);
  }
  function setAttendance(studentId: number, attendance: Attendance) {
    patch(studentId, { attendance });
  }
  function markAllPresent() {
    setSaved(false);
    setRows((current) => current?.map((row) => ({ ...row, attendance: 'present' })) ?? current);
  }

  async function save() {
    if (!rows || !lesson) return;
    setSaving(true); setError('');
    try {
      await saveTeacherJournal(groupId, {
        lesson_date: dateISO,
        homework: lesson.homework,
        entries: rows.map((row) => ({
          student_id: row.studentId,
          lesson_grade: row.lessonGrade,
          homework_grade: row.homeworkGrade,
          conduct_grade: row.conductGrade,
          attendance: row.attendance,
          note: row.note,
        })),
      });
      setSaved(true);
      onSaved();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Saqlab bölmadi.'); }
    finally { setSaving(false); }
  }

  if (error && !rows) return <div className="tp-journal"><p className="tp-alert" role="alert">{error}</p></div>;
  if (!rows) return <div className="tp-journal"><div className="tp-skeleton-list" aria-busy="true"><i /><i /></div></div>;

  const absent = rows.filter((row) => row.attendance === 'absent').length;
  const late = rows.filter((row) => row.attendance === 'late').length;

  return <div className="tp-journal">
    {!lesson ? <p className="tp-note">Bu kun uçun dars rejasi yöq. Menejer mavzu qöşgaç davomat va baho kiritiş mumkin böladi.</p> : <>
      <div className="tp-journal-bar">
        <div className="tp-topic"><small>Mavzu</small><b>{lesson.topic}</b></div>
        <div className="tp-journal-sum"><span>{rows.length - absent - late} keldi</span><span>{late} keçikdi</span><span>{absent} yöq</span></div>
        <button type="button" className="tp-btn" onClick={markAllPresent}><Check size={15} /> Hammasi keldi</button>
      </div>

      <div className="tp-roster" role="table" aria-label="Öquvçilar röyxati">
        <div className="tp-roster-head" role="row"><span role="columnheader">№</span><span role="columnheader">Öquvçi</span><span role="columnheader">Davomat</span><span role="columnheader">Uyga vazifa bahosi</span></div>
        {rows.map((row, index) => <div key={row.studentId} role="row" className={`tp-student is-${row.attendance}`}>
          <span className="tp-student-no">{index + 1}</span>
          <span className="tp-name-cell">
            <span className="tp-student-name">{row.fullName}</span>
            <PhoneMarkButton groupId={groupId} studentId={row.studentId} absent={row.attendance === 'absent'} phone={row.phone}
              onChange={(phone) => setRows((current) => current?.map((item) => (item.studentId === row.studentId ? { ...item, phone } : item)) ?? current)} />
          </span>
          <div className="tp-seg" role="group" aria-label={`${row.fullName} davomati`}>
            {ATTENDANCE.map((option) => <button key={option.value} type="button" className={`is-${option.value} ${row.attendance === option.value ? 'is-on' : ''}`} aria-pressed={row.attendance === option.value} onClick={() => setAttendance(row.studentId, option.value)}>{option.label}</button>)}
          </div>
          <div className="tp-grades" role="group" aria-label={`${row.fullName} uyga vazifa bahosi`}>
            {GRADES.map((grade) => <button key={grade} type="button" className={row.homeworkGrade === grade ? 'is-on' : ''} aria-pressed={row.homeworkGrade === grade} onClick={() => patch(row.studentId, { homeworkGrade: row.homeworkGrade === grade ? null : grade })}>{grade}</button>)}
          </div>
        </div>)}
      </div>

      <div className="tp-journal-foot">
        <span className={saved ? 'tp-saved' : 'tp-hint'}>{error || (saved ? 'Saqlandi' : 'Baho faqat uyga vazifa uçun beriladi.')}</span>
        <button type="button" className="tp-btn is-primary" disabled={saving} onClick={() => void save()}>
          {saving ? <Loader2 size={15} className="tp-spin" /> : <Check size={15} />} Saqlaş
        </button>
      </div>
    </>}
  </div>;
}
