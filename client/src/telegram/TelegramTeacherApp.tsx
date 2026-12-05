import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpenCheck, CalendarCheck, CalendarDays, Check, ChevronRight, GraduationCap, LogOut, MessageSquare, RotateCw, Save, ShieldCheck, Smartphone, UserRound, Users } from 'lucide-react';
import { getAdminToken, getAdminUser, isTeacherLoggedIn, loginAdmin, logoutAdmin } from '../services/auth';
import { getTeacherDashboard, getTeacherJournal, saveTeacherJournal, type JournalRosterEntry, type TeacherDashboardData, type TeacherDashboardLesson, type TeacherGroup } from '../services/teacherApi';
import KpiPanel from '../results/KpiPanel';
import { seedDemoData } from '../results/demoSeed';
import TeacherEventsPage from '../teacher/TeacherEventsPage';
import TeacherMessagesPage from '../teacher/TeacherMessagesPage';
import '../teacher/teacher-results.css';
import '../messages/messages.css';
import './telegram-teacher.css';

type View = 'login' | 'today' | 'groups' | 'plans' | 'events' | 'messages' | 'journal' | 'profile';
type TabView = 'today' | 'groups' | 'plans' | 'events' | 'messages' | 'profile';
type JournalReturn = 'today' | 'groups' | 'plans';

const apiDate = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const parseLocalDate = (value: string) => {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
};
const uzDate = new Intl.DateTimeFormat('uz-UZ', { weekday: 'long', day: 'numeric', month: 'long' });
const formatLessonDate = (value: string) => uzDate.format(parseLocalDate(value));
const dayNumber = () => new Date().getDay() || 7;
const dayNumberOf = (value: string) => parseLocalDate(value).getDay() || 7;
const lessonTime = (lesson: TeacherDashboardLesson) => {
  const slot = lesson.schedule.find((item) => item.day_of_week === dayNumberOf(lesson.lessonDate));
  return slot ? `${slot.start_time.slice(0, 5)}–${slot.end_time.slice(0, 5)}` : '';
};
const gradeFields = [
  ['lessonGrade', 'Dars'], ['homeworkGrade', 'Vazifa'], ['conductGrade', 'Xulq'],
] as const;

type TelegramWebApp = {
  initData?: string;
  ready?: () => void;
  expand?: () => void;
};
declare global { interface Window { Telegram?: { WebApp?: TelegramWebApp } } }

export default function TelegramTeacherApp() {
  const [view, setView] = useState<View>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [dashboard, setDashboard] = useState<TeacherDashboardData | null>(null);
  const [selectedGroup, setSelectedGroup] = useState<TeacherGroup | null>(null);
  const [journalDate, setJournalDate] = useState(apiDate());
  const [journalReturn, setJournalReturn] = useState<JournalReturn>('today');
  const [rows, setRows] = useState<JournalRosterEntry[]>([]);
  const [lessonExists, setLessonExists] = useState(false);
  const [homework, setHomework] = useState('');
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const tg = window.Telegram?.WebApp;

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try { setDashboard(await getTeacherDashboard()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Ma’lumotlarni yuklab bo‘lmadi.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { tg?.ready?.(); tg?.expand?.(); }, [tg]);
  useEffect(() => { if (isTeacherLoggedIn() && getAdminToken()) { setView('today'); void loadDashboard(); } }, [loadDashboard]);

  const orderedGroups = useMemo(() => {
    if (!dashboard) return [];
    const today = apiDate();
    const todayIds = new Set(dashboard.upcomingLessons.filter((lesson) => lesson.lessonDate === today).map((lesson) => lesson.groupId));
    const hasClassToday = (group: TeacherGroup) => todayIds.has(group.id) || group.schedule.some((slot) => slot.day_of_week === dayNumber());
    return [...dashboard.groups].sort((a, b) => Number(hasClassToday(b)) - Number(hasClassToday(a)));
  }, [dashboard]);

  const today = apiDate();
  const todayLessons = useMemo(() => {
    const map = new Map<number, TeacherDashboardLesson>();
    for (const lesson of dashboard?.upcomingLessons ?? []) {
      if (lesson.lessonDate === today) map.set(lesson.groupId, lesson);
    }
    return map;
  }, [dashboard, today]);
  const todayGroups = useMemo(() => orderedGroups.filter((group) => todayLessons.has(group.id) || group.schedule.some((slot) => slot.day_of_week === dayNumber())), [orderedGroups, todayLessons]);
  const plannedLessons = useMemo(() => [...(dashboard?.upcomingLessons ?? [])].sort((a, b) => a.lessonDate.localeCompare(b.lessonDate) || a.groupName.localeCompare(b.groupName)), [dashboard]);

  async function openJournal(group: TeacherGroup, date: string, from: JournalReturn) {
    setSelectedGroup(group);
    setJournalDate(date);
    setJournalReturn(from);
    setView('journal');
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const journal = await getTeacherJournal(group.id, date);
      setRows(journal.students);
      setHomework(journal.lesson?.homework ?? '');
      setLessonExists(Boolean(journal.lesson));
      if (!journal.lesson) setNotice(`${formatLessonDate(date)} uchun dars rejasi yo‘q. Jurnalni saqlashdan oldin menejer dars rejasini kiritishi kerak.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Guruh ma’lumotlarini ochib bo‘lmadi.');
    } finally { setLoading(false); }
  }

  function updateRow<K extends keyof JournalRosterEntry>(studentId: number, key: K, value: JournalRosterEntry[K]) {
    setRows((current) => current.map((row) => row.studentId === studentId ? { ...row, [key]: value } : row));
  }

  async function saveJournal() {
    if (!selectedGroup || rows.length === 0) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await saveTeacherJournal(selectedGroup.id, {
        lesson_date: journalDate, homework,
        entries: rows.map((row) => ({
          student_id: row.studentId,
          lesson_grade: row.lessonGrade,
          homework_grade: row.homeworkGrade,
          conduct_grade: row.conductGrade,
          attendance: row.attendance,
          note: row.note,
        })),
      });
      setNotice('Jurnal saqlandi. Ma’lumot website panelida ham ko‘rinadi.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Jurnalni saqlab bo‘lmadi.'); }
    finally { setSaving(false); }
  }

  async function handleLogin() {
    if (!email || !password) {
      setError('Email va parolni kiriting.');
      return;
    }
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await loginAdmin(email, password);
      if (result.user.role !== 'teacher') {
        setError('Bu hisob o‘qituvchi emas. Iltimos, o‘qituvchi hisobi bilan kiring.');
        logoutAdmin();
        return;
      }
      setView('today');
      void loadDashboard();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Kirishda xatolik.');
    } finally { setBusy(false); }
  }

  function signOut() {
    logoutAdmin(); setView('login'); setDashboard(null); setSelectedGroup(null); setError('');
  }

  function goTab(tab: TabView) {
    setView(tab); setError(''); setNotice(''); setSelectedGroup(null);
  }

  const user = getAdminUser();
  const initials = user?.fullName?.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() ?? 'U';
  const activeTab: TabView = view === 'journal' ? journalReturn : view === 'login' ? 'today' : view;

  if (view === 'login') return <main className="tg-app tg-login-page">
    <div className="tg-login-orbit tg-orbit-one" /><div className="tg-login-orbit tg-orbit-two" />
    <section className="tg-login-card">
      <div className="tg-brand"><span className="tg-brand-icon"><BookOpenCheck size={24} /></span><span><b>TODAY TA’LIM</b><small>O‘QITUVCHI KABINETI</small></span></div>
      <div className="tg-login-lock"><ShieldCheck size={27} /></div>
      <p className="tg-kicker">TELEGRAM WEB APP</p>
      <h1>O‘qituvchi<br /><em>kabineti.</em></h1>
      <p className="tg-lead">Davomat va jurnalni telefoningizdan tez va qulay boshqaring.</p>
      {error && <p className="tg-alert" role="alert">{error}</p>}
      <div className="tg-login-form">
        <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} />
        <input type="password" placeholder="Parol" value={password} onChange={(e) => setPassword(e.target.value)} disabled={busy} />
        <button className="tg-primary tg-login-button" type="button" disabled={busy} onClick={() => void handleLogin()}>
          {busy ? <><RotateCw size={18} className="tg-spin" /> Kirilmoqda…</> : <>Kirish <ChevronRight size={18} /></>}
        </button>
      </div>
      <p className="tg-login-foot">Email va parolingizni kiriting. O‘qituvchi hisobi kerak.</p>
    </section>
    <span className="tg-login-brandline">TODAY TA’LIM <i /> ROZIY MAKTABI</span>
  </main>;

  return <main className="tg-app tg-workspace">
    <header className="tg-topbar"><span className="tg-brand-icon"><BookOpenCheck size={21} /></span><span className="tg-topbar-brand"><b>TODAY TA’LIM</b><small>O‘QITUVCHI</small></span><button className="tg-avatar" type="button" onClick={() => goTab('profile')}>{initials}</button></header>
    <div className="tg-content">
      {view === 'today' && <>
        <header className="tg-page-title"><div><p className="tg-kicker">{uzDate.format(new Date())}</p><h1>Bugungi darslar</h1><p className="tg-subtitle">Bugun bo‘ladigan darslaringiz.</p></div><button className="tg-icon-button" type="button" onClick={() => void loadDashboard()} aria-label="Yangilash"><RotateCw size={19} /></button></header>
        {error && <p className="tg-alert" role="alert">{error}</p>}
        {loading && !dashboard ? <div className="tg-loading"><span className="tg-spinner" />Yuklanmoqda</div> : <>
          <section className="tg-today-block"><div className="tg-section-heading"><div><span className="tg-section-mark"><CalendarDays size={16} /></span><div><h2>Bugun</h2><p>{todayGroups.length ? `${todayGroups.length} ta guruh` : 'Bugun jadvalda dars yo‘q'}</p></div></div></div>
            {todayGroups.length ? <div className="tg-group-list">{todayGroups.map((group) => {
              const lesson = todayLessons.get(group.id);
              return <GroupCard key={group.id} group={group} lesson={lesson} today onOpen={() => void openJournal(group, lesson?.lessonDate ?? today, 'today')} />;
            })}</div> : <div className="tg-empty-mini"><span>☼</span><p>Bugun uchun dars belgilanmagan</p></div>}
          </section>
        </>}
      </>}

      {view === 'groups' && <>
        <header className="tg-page-title"><div><p className="tg-kicker">SINFLARINGIZ</p><h1>Guruhlar</h1><p className="tg-subtitle">Barcha biriktirilgan guruhlar.</p></div><button className="tg-icon-button" type="button" onClick={() => void loadDashboard()} aria-label="Yangilash"><RotateCw size={19} /></button></header>
        {error && <p className="tg-alert" role="alert">{error}</p>}
        {loading && !dashboard ? <div className="tg-loading"><span className="tg-spinner" />Yuklanmoqda</div> : orderedGroups.length ? <div className="tg-group-list">{orderedGroups.map((group) => <GroupCard key={group.id} group={group} onOpen={() => void openJournal(group, group.nextLessonDate ?? today, 'groups')} />)}</div> : <div className="tg-empty-state"><span><Users size={22} /></span><strong>Guruhlar hali biriktirilmagan</strong><p>Administrator guruhni profilingizga biriktirgach, ro‘yxat shu yerda ko‘rinadi.</p></div>}
      </>}

      {view === 'plans' && <>
        <header className="tg-page-title"><div><p className="tg-kicker">KEYINGI 14 KUN</p><h1>Jurnal</h1><p className="tg-subtitle">Dars rejalarini tanlab jurnalni oching.</p></div><button className="tg-icon-button" type="button" onClick={() => void loadDashboard()} aria-label="Yangilash"><RotateCw size={19} /></button></header>
        {error && <p className="tg-alert" role="alert">{error}</p>}
        {loading && !dashboard ? <div className="tg-loading"><span className="tg-spinner" />Yuklanmoqda</div> : plannedLessons.length ? <div className="tg-lesson-list">{plannedLessons.map((lesson) => {
          const group = dashboard?.groups.find((item) => item.id === lesson.groupId);
          const time = lessonTime(lesson);
          return <button key={lesson.id} type="button" className="tg-lesson-card" disabled={!group} onClick={() => group && void openJournal(group, lesson.lessonDate, 'plans')}>
            <span className="tg-lesson-date"><strong>{parseLocalDate(lesson.lessonDate).getDate()}</strong><small>{new Intl.DateTimeFormat('uz-UZ', { month: 'short' }).format(parseLocalDate(lesson.lessonDate))}</small></span>
            <span className="tg-lesson-main"><strong>{lesson.groupName}</strong><small>{lesson.topic || 'Dars rejasi'}{time ? ` · ${time}` : ''}</small></span>
            <ChevronRight className="tg-group-arrow" size={18} />
          </button>;
        })}</div> : <div className="tg-empty-state"><span><BookOpenCheck size={22} /></span><strong>Dars rejasi topilmadi</strong><p>Menejer guruhlaringiz uchun dars rejasi kiritgach, ular shu yerda ko‘rinadi.</p></div>}
      </>}

      {view === 'journal' && <>
        <button className="tg-back-link" type="button" onClick={() => { setView(journalReturn); setSelectedGroup(null); setError(''); setNotice(''); }}><ArrowLeft size={17} /> Orqaga</button>
        <header className="tg-page-title tg-journal-title"><div><p className="tg-kicker">{formatLessonDate(journalDate).toUpperCase()}</p><h1>{selectedGroup?.name ?? 'Guruh'}</h1><p className="tg-subtitle">Davomat va o‘quvchi baholarini belgilang.</p></div><span className="tg-roster-count"><Users size={15} /> {rows.length}</span></header>
        {notice && <p className="tg-notice" role="status"><Check size={17} />{notice}</p>}{error && <p className="tg-alert" role="alert">{error}</p>}
        {loading ? <div className="tg-loading"><span className="tg-spinner" />Jurnal yuklanmoqda</div> : rows.length ? <>
          <section className="tg-lesson-summary"><span className="tg-lesson-icon"><BookOpenCheck size={20} /></span><div><small>{formatLessonDate(journalDate)}</small><strong>{dashboard?.upcomingLessons.find((lesson) => lesson.groupId === selectedGroup?.id && lesson.lessonDate === journalDate)?.topic ?? 'Dars jurnali'}</strong></div><span className="tg-summary-pill">{rows.length} o‘quvchi</span></section>
          {selectedGroup && <div className="tg-roster">{rows.map((row, index) => <StudentCard key={row.studentId} row={row} number={index + 1} update={updateRow} />)}</div>}
          <section className="tg-homework-field"><label htmlFor="tg-homework">Uyga vazifa</label><textarea id="tg-homework" value={homework} onChange={(event) => setHomework(event.target.value)} placeholder="Vazifani yozing…" rows={2} /></section>
          <div className="tg-save-dock"><span>{rows.filter((row) => row.attendance !== 'absent').length}/{rows.length} o‘quvchi qatnashdi</span><button className="tg-primary" type="button" disabled={saving || !rows.length || !lessonExists} onClick={() => void saveJournal()}>{saving ? <span className="tg-spinner light" /> : <Save size={17} />}{saving ? 'Saqlanmoqda…' : 'Jurnalni saqlash'}</button></div>
        </> : <div className="tg-empty-state"><span><CalendarDays size={22} /></span><strong>O‘quvchilar topilmadi</strong><p>Guruhga o‘quvchilar biriktirilgach, jurnal shu yerda ochiladi.</p></div>}
      </>}

      {view === 'events' && <TeacherEventsPage />}
      {view === 'messages' && <TeacherMessagesPage />}

      {view === 'profile' && <>
        <header className="tg-page-title"><div><p className="tg-kicker">SHAXSIY MA’LUMOT</p><h1>Profil</h1><p className="tg-subtitle">Telegram kabinetingiz.</p></div></header>
        <section className="tg-profile-card"><span className="tg-profile-avatar">{initials}</span><h2>{user?.fullName ?? 'O‘qituvchi'}</h2><p>O‘qituvchi</p><div className="tg-profile-divider" /><ProfileRow Icon={Smartphone} label="Email" value={user?.email ?? '—'} /><ProfileRow Icon={BookOpenCheck} label="Maktab" value="Roziy" /><ProfileRow Icon={Users} label="Filial" value="Asosiy filial" /></section>
        <div className="tg-kpi-block"><KpiPanel embedded /></div>
        {user && <button className="tg-demo" type="button" onClick={() => { seedDemoData(user.id, user.fullName); setNotice('Namunaviy ma’lumot qo‘shildi (mock).'); }}>Namunaviy ma’lumot qo‘shish (mock)</button>}
        {notice && <p className="tg-notice" role="status"><Check size={17} />{notice}</p>}
        <button className="tg-logout" type="button" onClick={signOut}><LogOut size={18} /> Hisobdan chiqish</button>
      </>}
    </div>
    <nav className="tg-bottom-nav" aria-label="Asosiy bo‘limlar">
      <button type="button" className={activeTab === 'today' ? 'active' : ''} onClick={() => goTab('today')}><CalendarDays size={19} /><span>Bugun</span></button>
      <button type="button" className={activeTab === 'groups' ? 'active' : ''} onClick={() => goTab('groups')}><Users size={19} /><span>Guruhlar</span></button>
      <button type="button" className={activeTab === 'plans' ? 'active' : ''} onClick={() => goTab('plans')}><BookOpenCheck size={19} /><span>Jurnal</span></button>
      <button type="button" className={activeTab === 'events' ? 'active' : ''} onClick={() => goTab('events')}><CalendarCheck size={19} /><span>Tadbirlar</span></button>
      <button type="button" className={activeTab === 'messages' ? 'active' : ''} onClick={() => goTab('messages')}><MessageSquare size={19} /><span>Xabarlar</span></button>
    </nav>
  </main>;
}

function GroupCard({ group, lesson, today = false, onOpen }: { group: TeacherGroup; lesson?: TeacherDashboardLesson; today?: boolean; onOpen: () => void }) {
  const slots = group.schedule.filter((slot) => !today || slot.day_of_week === dayNumber());
  const time = lesson ? lessonTime(lesson) : slots[0] ? `${slots[0].start_time.slice(0, 5)}–${slots[0].end_time.slice(0, 5)}` : '';
  return <button type="button" className={`tg-group-card ${today ? 'today' : ''}`} onClick={onOpen}>
    <span className="tg-group-icon"><GraduationCap size={20} /></span><span className="tg-group-main"><span className="tg-group-meta">{today ? 'BUGUNGI DARS' : 'GURUH'}{time && <i>{time}</i>}</span><strong>{group.name}</strong><small>{lesson?.topic ? lesson.topic : <><Users size={14} /> {group.studentCount} o‘quvchi <span>·</span> {group.schedule.length} dars/hafta</>}</small></span><ChevronRight className="tg-group-arrow" size={19} />
  </button>;
}

function StudentCard({ row, number, update }: { row: JournalRosterEntry; number: number; update: <K extends keyof JournalRosterEntry>(studentId: number, key: K, value: JournalRosterEntry[K]) => void }) {
  return <article className={`tg-student-card ${row.attendance === 'absent' ? 'is-absent' : ''}`}>
    <div className="tg-student-head"><span className="tg-student-number">{String(number).padStart(2, '0')}</span><div className="tg-student-name"><strong>{row.fullName}</strong><small>{row.grade}</small></div><button className={`tg-attendance ${row.attendance}`} type="button" onClick={() => update(row.studentId, 'attendance', row.attendance === 'absent' ? 'present' : 'absent')} aria-label={`${row.fullName}: ${row.attendance === 'absent' ? 'kelmadi, kelgan deb belgilash' : 'kelgan, kelmadi deb belgilash'}`}><span />{row.attendance === 'absent' ? 'Kelmadi' : row.attendance === 'late' ? 'Kechikdi' : 'Keldi'}</button></div>
    {row.attendance !== 'absent' && <div className="tg-grade-grid">{gradeFields.map(([key, label]) => <div className="tg-grade-control" key={key}><span>{label}</span><div>{[1, 2, 3, 4, 5].map((grade) => <button key={grade} className={row[key] === grade ? 'selected' : ''} type="button" aria-pressed={row[key] === grade} onClick={() => update(row.studentId, key, row[key] === grade ? null : grade)}>{grade}</button>)}</div></div>)}</div>}
  </article>;
}

function ProfileRow({ Icon, label, value }: { Icon: typeof UserRound; label: string; value: string }) {
  return <div className="tg-profile-row"><span><Icon size={17} /></span><div><small>{label}</small><strong>{value}</strong></div></div>;
}
