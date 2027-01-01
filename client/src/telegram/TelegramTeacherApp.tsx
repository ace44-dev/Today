import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Navigate } from 'react-router-dom';
import { BookOpenCheck, Landmark, RotateCcw, Trophy, CalendarDays, Check, MapPin, Sparkles, TrendingUp, ChevronLeft, ChevronRight, Clock, LogOut, Mail, MessageSquare, UserRound, X } from 'lucide-react';
import { markSignedOut } from './telegramApi';
import { attachHomeworkPdf } from '../services/homeworkPdf';
import { getAdminToken, getAdminUser, isTeacherLoggedIn, logoutAdmin } from '../services/auth';
import LessonSession from '../teacher/LessonSession';
import '../teacher/tp.css';
import { getTodayLessons, type TodayLessonItem } from '../services/teacherApi';
import { getTeacherDashboard, getTeacherJournal, saveTeacherJournal, type AttendanceWindow, type JournalRosterEntry, type TeacherDashboardData, type TeacherDashboardLesson, type TeacherGroup } from '../services/teacherApi';
import { currentMonthKey, kpiLedger, monthKey } from '../results/resultsStore';
import { useResults } from '../results/useResults';
import { eventKpiEntries } from '../results/eventsStore';
import { unreadCount } from '../messages/messagesStore';
import { useMessages } from '../messages/useMessages';
import { getEventsState, refreshEvents, subscribeEvents } from '../results/eventsStore';
import TeacherEventsPage from '../teacher/TeacherEventsPage';
import TeacherMessagesPage from '../teacher/TeacherMessagesPage';
import MobileTickets from './MobileTickets';
import MobilePay from './MobilePay';
import { MobileCoursePlan, MobileCredit, MobileRetakes, MobileTasks } from './MobileTeacherExtras';
import TeacherResultsPage from '../teacher/TeacherResultsPage';
import { getTickets } from '../services/ticketsApi';
import AttendanceNote from '../teacher/AttendanceNote';
import { lockOf, useNow } from '../teacher/attendanceWindow';
import '../teacher/teacher-results.css';
import '../messages/messages.css';
import './telegram-teacher.css';
import PhoneMarkButton from '../teacher/PhoneMarkButton';
import { ConfirmSheet, Empty, Loading, Notice, ScreenHeader, Section, Segmented, Sheet, TabBar } from './mobile/ui';
import { haptic, hasNativeBack, useNativeBack, useTelegramChrome } from './mobile/telegramChrome';

type View = 'login' | 'today' | 'events' | 'messages' | 'legacy' | 'journal' | 'profile' | 'kpi' | 'plan' | 'retakes' | 'credit' | 'results';
const PROFILE_SUBVIEWS: View[] = ['kpi', 'plan', 'retakes', 'credit', 'results'];
type TabView = 'today' | 'messages' | 'profile';
type JournalReturn = 'today';

const apiDate = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const parseLocalDate = (value: string) => {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
};
// Ba'zi Telegram WebView'larda uz-UZ lokali yo'q ("M12 25, Fri" chiqadi): sana qo'lda yoziladi.
const UZ_MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const UZ_DAYS = ['yakşanba', 'duşanba', 'seşanba', 'çorşanba', 'payşanba', 'juma', 'şanba'];
const uzDate = { format: (d: Date) => `${UZ_DAYS[d.getDay()]}, ${d.getDate()}-${UZ_MONTHS[d.getMonth()]}` };
const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
const formatLessonDate = (value: string) => capitalize(uzDate.format(parseLocalDate(value)));
const dayNumber = () => new Date().getDay() || 7;
const dayNumberOf = (value: string) => parseLocalDate(value).getDay() || 7;
const lessonTime = (lesson: TeacherDashboardLesson) => {
  const slot = lesson.schedule.find((item) => item.day_of_week === dayNumberOf(lesson.lessonDate));
  return slot ? `${slot.start_time.slice(0, 5)}–${slot.end_time.slice(0, 5)}` : '';
};
const dayHeading = (value: string) => {
  const diff = Math.round((parseLocalDate(value).getTime() - parseLocalDate(apiDate()).getTime()) / 86400000);
  return diff === 0 ? 'Bugun' : diff === 1 ? 'Ertaga' : formatLessonDate(value);
};
const DAY_SHORT = ['Du', 'Se', 'Ç', 'Pa', 'Ju', 'Ş', 'Ya'];
const scheduleText = (group: TeacherGroup) => {
  const slots = [...group.schedule].sort((a, b) => a.day_of_week - b.day_of_week);
  if (!slots.length) return 'Jadval belgilanmagan';
  const times = new Set(slots.map((slot) => slot.start_time.slice(0, 5)));
  return `${slots.map((slot) => DAY_SHORT[slot.day_of_week - 1] ?? '').join(' · ')}${times.size === 1 ? ` · ${slots[0].start_time.slice(0, 5)}` : ''}`;
};
const nowMinutes = () => { const date = new Date(); return date.getHours() * 60 + date.getMinutes(); };
const toMinutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
type TodayStatus = 'live' | 'next' | 'done' | 'later';
type TodayItem = { group: TeacherGroup; lesson?: TeacherDashboardLesson; start: string; end: string; status: TodayStatus };
const ATTENDANCE_LABEL = { present: 'Keldi', absent: 'Kelmadi', late: 'Keçikdi' } as const;
const initialsOf = (name: string) => name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
const snapshot = (rows: JournalRosterEntry[], homework: string) => JSON.stringify([rows.map((row) => [row.studentId, row.attendance, row.lessonGrade, row.homeworkGrade, row.conductGrade]), homework]);

export default function TelegramTeacherApp() {
  const [view, setView] = useState<View>(() => (isTeacherLoggedIn() ? 'today' : 'login'));
  const [dashboard, setDashboard] = useState<TeacherDashboardData | null>(null);
  const [selectedGroup, setSelectedGroup] = useState<TeacherGroup | null>(null);
  const [journalDate, setJournalDate] = useState(apiDate());
  const [journalReturn, setJournalReturn] = useState<JournalReturn>('today');
  const [rows, setRows] = useState<JournalRosterEntry[]>([]);
  const [lessonExists, setLessonExists] = useState(false);
  const [attWin, setAttWin] = useState<AttendanceWindow | null>(null);
  const nowMs = useNow();
  /** Davomat muddati o'tgan dars yopiq (menejer oladi); menejer olgan darsda davomat belgilari o'zgarmaydi. */
  const lock = lockOf(attWin, nowMs);
  const [homework, setHomework] = useState('');
  const [hwMaterial, setHwMaterial] = useState<{ url: string; name: string } | null>(null);
  const [hwBusy, setHwBusy] = useState(false);
  const [hwNote, setHwNote] = useState('');
  const hwFile = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [toast, setToast] = useState('');
  const [clock, setClock] = useState(nowMinutes);
  const [hwOpen, setHwOpen] = useState(false);
  const [confirmOut, setConfirmOut] = useState(false);
  const [sel, setSel] = useState(0);
  const [phase, setPhase] = useState<'attendance' | 'grades'>('attendance');
  const selRef = useRef<HTMLLIElement>(null);
  const [mode, setMode] = useState<'schedule' | 'groups'>('schedule');
  const [sessions, setSessions] = useState<TodayLessonItem[]>([]);
  const loadSessions = useCallback(() => { if (!isTeacherLoggedIn() || !getAdminToken()) return; getTodayLessons().then((r) => setSessions(r.lessons)).catch(() => undefined); }, []);
  useEffect(() => {
    loadSessions();
    const timer = window.setInterval(loadSessions, 60_000);
    return () => window.clearInterval(timer);
  }, [loadSessions]);
  const [saved, setSaved] = useState('');
  const messages = useMessages();
  // Murojaatlarga kelgan javoblar soni (tab belgisi uchun); ekran ochilmasa ham har daqiqada yangilanadi.
  const [ticketUnread, setTicketUnread] = useState(0);
  const [openTasks, setOpenTasks] = useState(0);
  useEffect(() => {
    if (view === 'login') return undefined;
    const pull = () => { getTickets().then((d) => setTicketUnread(d.mine.filter((t) => !t.authorSeenAt).length + d.inbox.filter((t) => !t.staffSeenAt).length)).catch(() => undefined); };
    pull();
    const timer = window.setInterval(pull, 60_000);
    return () => window.clearInterval(timer);
  }, [view]);
  const { events } = useSyncExternalStore(subscribeEvents, getEventsState);
  const [eventsFrom, setEventsFrom] = useState<'today' | 'profile'>('today');
  useTelegramChrome();

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try { setDashboard(await getTeacherDashboard()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Ma’lumotlarni yuklab bölmadi.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { document.body.style.background = '#f4f5f8'; }, []);
  const signedIn = view !== 'login';
  useEffect(() => { if (signedIn) void refreshEvents(); }, [signedIn]);
  useEffect(() => {
    const timer = window.setInterval(() => setClock(nowMinutes()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(''), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible' && isTeacherLoggedIn() && getAdminToken()) void getTeacherDashboard().then(setDashboard).catch(() => undefined); };
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, []);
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

  const todayItems = useMemo(() => {
    const now = clock;
    const items = todayGroups.map((group) => {
      const lesson = todayLessons.get(group.id);
      const slot = (lesson?.schedule ?? group.schedule).find((item) => item.day_of_week === dayNumber());
      return { group, lesson, start: slot?.start_time.slice(0, 5) ?? '', end: slot?.end_time.slice(0, 5) ?? '' };
    }).sort((a, b) => a.start.localeCompare(b.start));
    const nextIndex = items.findIndex((item) => item.start && toMinutes(item.start) > now);
    return items.map((item, index): TodayItem => ({
      ...item,
      status: !item.start || !item.end ? 'later' : now >= toMinutes(item.end) ? 'done' : now >= toMinutes(item.start) ? 'live' : index === nextIndex ? 'next' : 'later',
    }));
  }, [todayGroups, todayLessons, clock]);
  const planDays = useMemo(() => {
    const map = new Map<string, TeacherDashboardLesson[]>();
    plannedLessons.forEach((lesson) => map.set(lesson.lessonDate, [...(map.get(lesson.lessonDate) ?? []), lesson]));
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, lessons]): [string, TeacherDashboardLesson[]] => [date, [...lessons].sort((x, y) => lessonTime(x).localeCompare(lessonTime(y)))]);
  }, [plannedLessons]);
  const journalTopic = dashboard?.upcomingLessons.find((lesson) => lesson.groupId === selectedGroup?.id && lesson.lessonDate === journalDate)?.topic ?? '';

  async function openJournal(group: TeacherGroup, date: string, from: JournalReturn) {
    setSelectedGroup(group);
    setJournalDate(date);
    setJournalReturn(from);
    setView('journal');
    setSel(0);
    setPhase('attendance');
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const journal = await getTeacherJournal(group.id, date);
      setRows(journal.students);
      setHomework(journal.lesson?.homework ?? '');
      setHwMaterial(null); setHwNote('');
      setSaved(snapshot(journal.students, journal.lesson?.homework ?? ''));
      setLessonExists(Boolean(journal.lesson));
      setAttWin(journal.lesson?.attendance ?? null);
      if (!journal.lesson) setNotice(`${formatLessonDate(date)} uçun dars rejasi yöq. Jurnalni saqlaşdan oldin menejer dars rejasini kiritişi kerak.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Guruh ma’lumotlarini oçib bölmadi.');
    } finally { setLoading(false); }
  }

  function updateRow<K extends keyof JournalRosterEntry>(studentId: number, key: K, value: JournalRosterEntry[K]) {
    setRows((current) => current.map((row) => row.studentId === studentId ? { ...row, [key]: value } : row));
  }

  const gradeRows = rows.filter((row) => row.attendance !== 'absent');
  const current = gradeRows[Math.min(sel, gradeRows.length - 1)];
  const currentIndex = current ? gradeRows.indexOf(current) : 0;
  useEffect(() => { if (phase === 'grades') selRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [sel, phase]);
  function setAtt(studentId: number, value: JournalRosterEntry['attendance']) {
    if (lock !== null) return;
    setRows((list) => list.map((row) => row.studentId === studentId ? { ...row, attendance: value, lessonGrade: value === 'absent' ? null : row.lessonGrade } : row));
    haptic.tap();
  }
  function startGrades() { setSel(0); setPhase('grades'); haptic.light(); window.scrollTo({ top: 0 }); }
  function setGrade(grade: number) {
    if (!current || lock === 'all') return;
    const same = current.lessonGrade === grade;
    updateRow(current.studentId, 'lessonGrade', same ? null : grade);
    haptic.tap();
    if (same) return;
    if (currentIndex + 1 < gradeRows.length) setSel(currentIndex + 1);
    else setToast('Hammasi baholandi · Saqlang');
  }

  /** Vazifa PDF i: dars materiali sifatida biriktiriladi, AI undan vazifa matnini tayyorlaydi (mavjud matn o'chmaydi, oxiriga qo'shiladi). */
  async function onHomeworkPdf(file: File | undefined) {
    if (!file) return;
    setHwBusy(true); setHwNote('');
    try {
      const result = await attachHomeworkPdf(file);
      setHwMaterial({ url: result.url, name: result.name });
      if (result.homework) {
        setHomework((current) => (current.trim() ? `${current.trim()}\n\n${result.homework}` : result.homework));
        setHwNote('PDF biriktirildi, vazifa matni tayyorlandi. Tekşirib, jurnalni saqlang.');
      } else {
        setHwNote(`PDF biriktirildi. ${result.aiError || 'AI matn tayyorlay olmadi.'}`);
      }
      haptic.success();
    } catch (cause) { setHwNote(cause instanceof Error ? cause.message : 'PDF ni yuklab bölmadi.'); haptic.error(); }
    finally { setHwBusy(false); }
  }

  async function saveJournal() {
    if (!selectedGroup || rows.length === 0) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await saveTeacherJournal(selectedGroup.id, {
        lesson_date: journalDate, homework,
        ...(hwMaterial ? { materialUrl: hwMaterial.url, materialName: hwMaterial.name } : {}),
        entries: rows.map((row) => ({
          student_id: row.studentId,
          lesson_grade: row.lessonGrade,
          homework_grade: row.homeworkGrade,
          conduct_grade: row.conductGrade,
          attendance: row.attendance,
          note: row.note,
        })),
      });
      setSaved(snapshot(rows, homework));
      setHwMaterial(null);
      setToast('Jurnal saqlandi');
      haptic.success();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Jurnalni saqlab bölmadi.'); haptic.error(); }
    finally { setSaving(false); }
  }

  function signOut() {
    logoutAdmin(); markSignedOut(); setConfirmOut(false); setView('login'); setDashboard(null); setSelectedGroup(null); setError('');
  }

  function goTab(tab: TabView) {
    setView(tab); setError(''); setNotice(''); setSelectedGroup(null);
  }

  const user = getAdminUser();
  const initials = user?.fullName ? initialsOf(user.fullName) : 'U';
  const activeTab: TabView = view === 'journal' ? journalReturn : view === 'login' ? 'today' : view === 'events' ? eventsFrom : PROFILE_SUBVIEWS.includes(view) ? 'profile' : view === 'legacy' ? 'messages' : (view as TabView);
  const myThreads = user ? messages.threads.filter((thread) => thread.teacherId === user.id) : [];
  const unread = ticketUnread + (user ? messages.threads.filter((thread) => thread.teacherId === user.id).reduce((sum, thread) => sum + unreadCount(thread, 'teacher'), 0) : 0);
  const { results: kpiResults } = useResults();
  const monthPoints = useMemo(() => {
    const month = currentMonthKey();
    const entries = [...kpiLedger(kpiResults, user?.id ?? 0), ...eventKpiEntries(events, user?.id ?? 0)].filter((entry) => monthKey(entry.at) === month);
    return {
      total: entries.reduce((sum, entry) => sum + entry.points, 0),
      earned: entries.filter((entry) => entry.kind === 'earn').reduce((sum, entry) => sum + entry.points, 0),
      revoked: entries.filter((entry) => entry.kind === 'revoke').reduce((sum, entry) => sum + entry.points, 0),
    };
  }, [kpiResults, events, user?.id]);
  const dirty = view === 'journal' && saved !== '' && (saved !== snapshot(rows, homework) || hwMaterial !== null);

  const leaveJournal = useCallback(() => {
    if (dirty && !window.confirm('Saqlanmagan özgarişlar bor. Çiqsangiz, ular öçadi.')) return;
    setView(journalReturn); setSelectedGroup(null); setError(''); setNotice('');
  }, [dirty, journalReturn]);
  const leaveEvents = useCallback(() => setView(eventsFrom), [eventsFrom]);
  useNativeBack(view === 'journal', leaveJournal);
  useNativeBack(view === 'events', leaveEvents);
  useNativeBack(PROFILE_SUBVIEWS.includes(view), () => setView('profile'));
  useNativeBack(view === 'legacy', () => setView('messages'));
  const openEvents = (from: 'today' | 'profile') => { setEventsFrom(from); setView('events'); setError(''); setNotice(''); };
  const openEventList = events
    .filter((event) => event.status === 'active' && event.date >= today && !event.roles.some((role) => role.assignments.some((item) => item.teacherId === user?.id)))
    .map((event) => ({ event, free: event.roles.reduce((sum, role) => sum + Math.max(0, role.slots - role.assignments.length), 0) }))
    .filter((entry) => entry.free > 0)
    .sort((a, b) => a.event.date.localeCompare(b.event.date));
  const activeEvents = events.filter((event) => event.status === 'active' && event.date >= today).length;

  const graded = rows.filter((row) => row.attendance !== 'absent' && row.lessonGrade !== null).length;
  const presentCount = rows.filter((row) => row.attendance !== 'absent').length;
  const journalLesson = dashboard?.upcomingLessons.find((lesson) => lesson.groupId === selectedGroup?.id && lesson.lessonDate === journalDate);
  const journalSlot = (journalLesson?.schedule ?? selectedGroup?.schedule ?? []).find((item) => item.day_of_week === dayNumberOf(journalDate));
  const journalWhen = [formatLessonDate(journalDate), journalSlot ? `${journalSlot.start_time.slice(0, 5)}–${journalSlot.end_time.slice(0, 5)}` : '', journalTopic].filter(Boolean).join(' · ');

  if (view === 'login') return <Navigate to="/telegram" replace />;

  const tabs = [
    { id: 'today', label: 'Darslar', icon: <CalendarDays size={22} /> },
    { id: 'messages', label: 'Murojaatlar', icon: <MessageSquare size={22} />, badge: unread },
    { id: 'profile', label: 'Profil', icon: <UserRound size={22} />, badge: openEventList.length },
  ];
  const backButton = (onClick: () => void) => !hasNativeBack() && <button className="m-back" type="button" onClick={onClick}><ChevronLeft size={22} /> Orqaga</button>;

  return <main className={`m-app tg-v-${view === 'kpi' ? 'profile' : view} ${view === 'journal' && phase === 'grades' ? 'is-focused' : ''}`}>
    {view === 'today' && <>
      <ScreenHeader eyebrow={capitalize(uzDate.format(new Date()))} title="Darslar" />
      {openEventList[0] && <button type="button" className="m-banner" onClick={() => openEvents('today')}>
        <span className="m-banner-dot" aria-hidden />
        <span className="m-card-body"><b>{openEventList[0].event.title}</b><small>{formatLessonDate(openEventList[0].event.date)} · {openEventList[0].free} ta böş rol{openEventList.length > 1 ? ` · yana ${openEventList.length - 1} ta tadbir` : ''}</small></span>
        <ChevronRight size={18} className="m-chev" />
      </button>}
      <Segmented value={mode} onChange={setMode} options={[{ id: 'schedule', label: 'Jadval' }, { id: 'groups', label: 'Guruhlar' }]} />
      {error && <Notice tone="error">{error}</Notice>}
      {loading && !dashboard ? <Loading /> : mode === 'schedule' ? <>
        <Section title={todayItems.length ? `Bugun · ${todayItems.length} ta dars` : 'Bugun'}>
          {todayItems.length ? <ul className="m-cards">{todayItems.map((item) => <li key={item.group.id}><button type="button" onClick={() => void openJournal(item.group, item.lesson?.lessonDate ?? today, 'today')}>
            <span className="m-card-time"><b>{item.start || '—'}</b><small>{item.end}</small></span>
            <span className="m-card-body"><b>{item.group.name}</b><small>{[item.lesson?.topic, `${item.group.studentCount} öquvçi`].filter(Boolean).join(' · ')}</small></span>
            <ChevronRight size={18} className="m-chev" />
          </button>{(() => {
            const session = sessions.find((x) => x.groupId === item.group.id && x.startTime === item.start);
            return session ? <div className="tp-inline"><LessonSession item={session} onChange={loadSessions} /></div> : null;
          })()}</li>)}</ul> : <p className="m-daysum">Bugun dars yöq.</p>}
        </Section>
        {planDays.filter(([date]) => date !== today).map(([date, lessons]) => <Section key={date} title={dayHeading(date)}>
          <ul className="m-cards">{lessons.map((lesson) => {
            const group = dashboard?.groups.find((item) => item.id === lesson.groupId);
            const time = lessonTime(lesson).split('–');
            return <li key={lesson.id}><button type="button" disabled={!group} onClick={() => group && void openJournal(group, lesson.lessonDate, 'today')}>
              <span className="m-card-time"><b>{time[0] || '—'}</b><small>{time[1] ?? ''}</small></span>
              <span className="m-card-body"><b>{lesson.groupName}</b><small>{lesson.topic || 'Dars rejasi'}</small></span>
              <ChevronRight size={18} className="m-chev" />
            </button></li>;
          })}</ul>
        </Section>)}
        {!todayItems.length && !planDays.some(([date]) => date !== today) && <Empty title="Yaqin darslar yöq" text="Menejer dars rejasini kiritgaç, şu yerda körinadi." />}
      </> : orderedGroups.length ? <Section title={`${orderedGroups.length} ta guruh · ${orderedGroups.reduce((sum, group) => sum + group.studentCount, 0)} öquvçi`}>
        <ul className="m-cards">{orderedGroups.map((group) => <li key={group.id}><button type="button" onClick={() => void openJournal(group, group.nextLessonDate ?? today, 'today')}>
          <span className="m-card-body"><b>{group.name}</b><small>{scheduleText(group)}</small></span>
          <span className="m-card-side"><b>{group.studentCount}</b><small>öquvçi</small></span>
          <ChevronRight size={18} className="m-chev" />
        </button></li>)}</ul>
      </Section> : <Empty title="Guruh yöq" text="Administrator guruhni biriktirgaç, şu yerda körinadi." />}
    </>}

    {view === 'journal' && <>
      {backButton(leaveJournal)}
      <div className="m-jhead">
        <div className="m-jtitle"><h1>{selectedGroup?.name ?? 'Guruh'}</h1><p>{journalWhen}</p></div>
        {rows.length > 0 && <button type="button" className={`m-jsave ${dirty ? 'is-dirty' : ''}`} disabled={saving || !lessonExists || !dirty || lock === 'all'} onClick={() => void saveJournal()}>{saving ? 'Saqlanmoqda…' : dirty ? 'Saqlaş' : 'Saqlandi'}</button>}
      </div>
      {notice && <Notice>{notice}</Notice>}{error && <Notice tone="error">{error}</Notice>}
      {!loading && journalDate <= today && <AttendanceNote window={attWin} />}
      {loading ? <Loading text="Jurnal yuklanmoqda" /> : rows.length ? <>
        <Segmented value={phase} onChange={(next) => { if (next === 'grades') startGrades(); else setPhase('attendance'); }} options={[{ id: 'attendance', label: '1 · Davomat' }, { id: 'grades', label: '2 · Baho' }]} />
        {phase === 'attendance' ? <>
          <div className="m-jstat"><span><b>{presentCount}</b> keldi · <b>{rows.length - presentCount}</b> kelmadi</span><button type="button" className="m-link" disabled={lock !== null} onClick={() => { setRows((list) => list.map((row) => ({ ...row, attendance: 'present' }))); haptic.light(); }}>Hammasi keldi</button></div>
          <ul className="m-roster is-att">{rows.map((row) => <li key={row.studentId} className={row.attendance}>
            <span className="m-rname">{row.fullName}<small>{ATTENDANCE_LABEL[row.attendance]}</small>
              {selectedGroup && <span className="m-phone"><PhoneMarkButton groupId={selectedGroup.id} studentId={row.studentId} absent={row.attendance === 'absent'} phone={row.phone}
                onChange={(phone) => setRows((list) => list.map((item) => (item.studentId === row.studentId ? { ...item, phone } : item)))} /></span>}
            </span>
            <span className="m-att3" role="group" aria-label={`${row.fullName}: davomat`}>
              {([['present', Check, 'Keldi'], ['late', Clock, 'Keçikdi'], ['absent', X, 'Kelmadi']] as const).map(([value, Icon, label]) => <button key={value} type="button" className={`${value} ${row.attendance === value ? 'is-on' : ''}`} aria-label={label} aria-pressed={row.attendance === value} disabled={lock !== null} onClick={() => setAtt(row.studentId, value)}><Icon size={20} strokeWidth={2.6} /></button>)}
            </span>
          </li>)}</ul>
          <div className="m-cta"><button type="button" className="m-btn is-block" onClick={startGrades} disabled={presentCount === 0 || lock === 'all'}>{presentCount ? `Davomat tayyor · ${presentCount} ta öquvçini baholaş` : 'Heç kim kelmagan'}</button></div>
        </> : <>
          <div className="m-jstat"><span><b>{graded}</b>/{presentCount} baholandi</span><button type="button" className="m-link" onClick={() => setHwOpen(true)}>Uyga vazifa</button></div>
          <ul className="m-roster">{gradeRows.map((row, index) => <li key={row.studentId} ref={index === currentIndex ? selRef : undefined} className={`${index === currentIndex ? 'is-sel' : ''} ${row.attendance}`}>
            <button type="button" onClick={() => { setSel(index); haptic.tap(); }} aria-current={index === currentIndex}>
              <span className="m-rname">{row.fullName}{row.attendance === 'late' && <small>Keçikdi</small>}</span>
              <span className={`m-rgrade ${row.lessonGrade ? `is-set g${row.lessonGrade}` : ''}`}>{row.lessonGrade ?? ''}</span>
            </button>
          </li>)}</ul>
          {current && <div className="m-dock">
            <div className="m-dock-who"><b>{current.fullName}</b><span>{currentIndex + 1}/{gradeRows.length}</span></div>
            <div className="m-dock-grades" role="group" aria-label="Baho">{[1, 2, 3, 4, 5].map((grade) => <button key={grade} type="button" className={`g${grade} ${current.lessonGrade === grade ? 'is-on' : ''}`} aria-pressed={current.lessonGrade === grade} disabled={lock === 'all'} onClick={() => setGrade(grade)}>{grade}</button>)}</div>
          </div>}
        </>}
        {toast && <div className="m-toast" role="status">{toast}</div>}
      </> : <Empty title="Öquvçilar yöq" text="Guruhga öquvçilar biriktirilgaç, jurnal şu yerda oçiladi." />}
      {hwOpen && <Sheet title="Uyga vazifa" subtitle={journalWhen} onClose={() => setHwOpen(false)} footer={<button type="button" className="m-btn" onClick={() => setHwOpen(false)}>Tayyor</button>}>
        <textarea className="m-field" value={homework} onChange={(event) => setHomework(event.target.value)} placeholder="Vazifani yozing yoki PDF dan AI bilan töldiring…" rows={6} aria-label="Uyga vazifa" autoFocus />
        <input ref={hwFile} type="file" accept="application/pdf,.pdf" hidden onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; void onHomeworkPdf(file); }} />
        <button type="button" className="m-btn is-soft is-block" style={{ marginTop: 10 }} disabled={hwBusy} onClick={() => hwFile.current?.click()}><Sparkles size={18} /> {hwBusy ? 'AI öqimoqda…' : 'Vazifa PDF dan AI bilan töldiriş'}</button>
        {hwMaterial && <p style={{ marginTop: 8, fontSize: 13, color: 'var(--m-sub)' }}>Biriktirilgan PDF: {hwMaterial.name}</p>}
        {hwNote && <p role="status" style={{ marginTop: 8, fontSize: 13, color: 'var(--m-sub)' }}>{hwNote}</p>}
      </Sheet>}
    </>}

    {view === 'events' && <>{backButton(leaveEvents)}<TeacherEventsPage /></>}
    {view === 'messages' && <MobileTickets legacyCount={myThreads.length} onLegacy={() => setView('legacy')} tasks={<MobileTasks onCount={setOpenTasks} />} tasksCount={openTasks} />}
    {view === 'plan' && <>{backButton(() => setView('profile'))}<MobileCoursePlan /></>}
    {view === 'retakes' && <>{backButton(() => setView('profile'))}<MobileRetakes /></>}
    {view === 'credit' && <>{backButton(() => setView('profile'))}<MobileCredit /></>}
    {view === 'results' && <>{backButton(() => setView('profile'))}<section className="tg-web-embed"><TeacherResultsPage /></section></>}
    {view === 'legacy' && <>{backButton(() => setView('messages'))}<TeacherMessagesPage /></>}

    {view === 'kpi' && <>
      {backButton(() => setView('profile'))}
      <MobilePay />
    </>}

    {view === 'profile' && <div className="m-profile">
      <header className="m-me"><span className="m-me-avatar">{initials}</span><h1>{user?.fullName ?? 'Öqituvçi'}</h1><p>Öqituvçi</p></header>
      <button type="button" className="m-kpi" onClick={() => setView('kpi')}>
        <span className="m-kpi-top"><TrendingUp size={16} /> Oylik va KPI · {capitalize(UZ_MONTHS[new Date().getMonth()])}<ChevronRight size={18} className="m-chev" /></span>
        <b>{monthPoints.total}<i>ming söm</i></b>
        <small>+{monthPoints.earned} olingan · {monthPoints.revoked} bekor qilingan (ming söm)</small>
      </button>
      <ul className="m-menu">
        {([['plan', 'Kurs rejasi', <BookOpenCheck size={18} />], ['results', 'Natijalar', <Trophy size={18} />], ['retakes', 'Qayta ötiş', <RotateCcw size={18} />], ['credit', 'Avans / Qarz', <Landmark size={18} />]] as const).map(([id, label, icon]) =>
          <li key={id}><button type="button" onClick={() => setView(id)}>
            <span className="m-ico">{icon}</span>
            <span className="m-menu-t">{label}</span>
            <ChevronRight size={18} className="m-chev" />
          </button></li>)}
        <li><button type="button" onClick={() => openEvents('profile')}>
          <span className="m-ico"><CalendarDays size={18} /></span>
          <span className="m-menu-t">Tadbirlar</span>
          <span className="m-menu-v">{activeEvents ? `${activeEvents} ta faol` : 'Yöq'}</span>
          <ChevronRight size={18} className="m-chev" />
        </button></li>
      </ul>
      <ul className="m-menu m-info2">
        <li><span className="m-ico"><Mail size={18} /></span><span className="m-menu-t">Email</span><span className="m-menu-v">{user?.email ?? '—'}</span></li>
        <li><span className="m-ico"><MapPin size={18} /></span><span className="m-menu-t">Filial</span><span className="m-menu-v">{(user as { filialName?: string | null } | null)?.filialName || user?.branchName || '—'}</span></li>
      </ul>
      {notice && <Notice tone="success">{notice}</Notice>}
      <ul className="m-menu"><li><button type="button" className="is-danger" onClick={() => setConfirmOut(true)}><LogOut size={18} /> Hisobdan çiqiş</button></li></ul>
    </div>}

    {view !== 'journal' && <TabBar tabs={tabs} active={activeTab} onChange={(id) => goTab(id as TabView)} />}
    {confirmOut && <ConfirmSheet title="Hisobdan çiqasizmi?" text="Qayta kiriş uçun parol yoki kod kerak böladi." confirmLabel="Çiqiş" danger onConfirm={signOut} onCancel={() => setConfirmOut(false)} />}
  </main>;
}
