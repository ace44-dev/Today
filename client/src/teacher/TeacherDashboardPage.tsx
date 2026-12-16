import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  GraduationCap,
  LayoutDashboard,
  ListChecks,
  NotebookPen,
  Sparkles,
  Target,
  Timer,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { getTeacherDashboard, type TeacherDashboardData } from '../services/teacherApi';
import { getAdminUser } from '../services/auth';
import { teacherRoute } from './teacherRoutes';
import './teacher-dashboard.css';

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const WEEKDAYS = ['Yakşanba', 'Duşanba', 'Seşanba', 'Çorşanba', 'Payşanba', 'Juma', 'Şanba'];

type TaskStatus = 'pending' | 'progress' | 'done';
type TaskPriority = 'high' | 'mid' | 'low';

type TodayTask = {
  id: string;
  title: string;
  detail: string;
  time: string;
  status: TaskStatus;
  priority: TaskPriority;
  tag: string;
};

const MOCK_TASKS: TodayTask[] = [
  { id: 't1', title: '7-sinf jurnalini töldiriş', detail: 'Ingliz tili · 16:00 gaça', time: '09:30', status: 'progress', priority: 'high', tag: 'Jurnal' },
  { id: 't2', title: 'Uy vazifasini baholaş', detail: '8-sinf · 14 ta iş', time: '11:00', status: 'pending', priority: 'mid', tag: 'Baho' },
  { id: 't3', title: 'Dars rejasi tasdiqlaş', detail: 'Hafta 12 · menejer kutmoqda', time: '12:15', status: 'pending', priority: 'high', tag: 'Reja' },
  { id: 't4', title: 'Ota-onalar bilan boğlaniş', detail: 'Kam qatnagan öquvçi · 3 ta', time: '14:00', status: 'pending', priority: 'mid', tag: 'Aloqa' },
  { id: 't5', title: 'Bugungi dars mavzusini yoziş', detail: 'Present Perfect · 9-sinf', time: '08:40', status: 'done', priority: 'low', tag: 'Dars' },
  { id: 't6', title: 'Davomatni belgilaş', detail: 'Barça guruhlar · 08:00', time: '08:00', status: 'done', priority: 'low', tag: 'Davomat' },
];

const PRIORITY_LABEL: Record<TaskPriority, string> = { high: 'Şoşilinç', mid: 'Örtaça', low: 'Oddiy' };
const STATUS_LABEL: Record<TaskStatus, string> = { pending: 'Kutilmoqda', progress: 'Jarayonda', done: 'Bajarildi' };

function greetingByHour() {
  const hour = new Date().getHours();
  if (hour < 5) return 'Tungi soat';
  if (hour < 12) return 'Xayrli tong';
  if (hour < 17) return 'Xayrli kun';
  if (hour < 21) return 'Xayrli keç';
  return 'Xayrli tun';
}

export default function TeacherDashboardPage() {
  const [data, setData] = useState<TeacherDashboardData | null>(null);
  const [error, setError] = useState('');
  const [tasks, setTasks] = useState<TodayTask[]>(MOCK_TASKS);

  useEffect(() => {
    getTeacherDashboard()
      .then(setData)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Ma’lumotlarni yuklab bölmadi.'));
  }, []);

  const user = getAdminUser();
  const firstName = (user?.fullName ?? 'Öqituvçi').trim().split(/\s+/)[0];
  const now = new Date();
  const dateLabel = `${WEEKDAYS[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]} ${now.getFullYear()}`;
  const dayIndex = now.getDay() === 0 ? 7 : now.getDay();

  const stats = useMemo(() => {
    const groups = data?.groups.length ?? 0;
    const students = data?.groups.reduce((sum, group) => sum + group.studentCount, 0) ?? 0;
    const weekLessons = data?.groups.reduce((sum, group) => sum + group.schedule.length, 0) ?? 0;
    const upcoming = data?.upcomingLessons.length ?? 0;
    return { groups, students, weekLessons, upcoming };
  }, [data]);

  const todayLessons = !data
    ? []
    : data.groups
        .flatMap((group) => group.schedule.filter((slot) => slot.day_of_week === dayIndex).map((slot) => ({ group, slot })))
        .sort((a, b) => a.slot.start_time.localeCompare(b.slot.start_time));

  const nextLesson = todayLessons[0] ?? null;
  const doneCount = tasks.filter((task) => task.status === 'done').length;
  const progressCount = tasks.filter((task) => task.status === 'progress').length;
  const pendingCount = tasks.filter((task) => task.status === 'pending').length;
  const completion = tasks.length ? Math.round((doneCount / tasks.length) * 100) : 0;

  function cycleTask(id: string) {
    setTasks((current) => current.map((task) => {
      if (task.id !== id) return task;
      const order: TaskStatus[] = ['pending', 'progress', 'done'];
      const next = order[(order.indexOf(task.status) + 1) % order.length];
      return { ...task, status: next };
    }));
  }

  return <div className="teacher-dash">
    <header className="teacher-dash-greeting">
      <div className="teacher-dash-greet-copy">
        <span className="teacher-dash-eyebrow"><LayoutDashboard size={14} /> BUGUNGI IŞ JOYI</span>
        <h1>{greetingByHour()}, {firstName}</h1>
        <p>{dateLabel} · Roziy maktabi öqituvçisi paneli</p>
      </div>
      <div className="teacher-dash-date-card">
        <span className="teacher-dash-date-day">{now.getDate()}</span>
        <span className="teacher-dash-date-meta"><b>{MONTHS[now.getMonth()]}</b><small>{WEEKDAYS[now.getDay()]}</small></span>
      </div>
    </header>

    {error && <p className="teacher-alert" role="alert">{error}</p>}

    <div className="teacher-dash-layout">
      <div className="teacher-dash-main">
        <section className="teacher-dash-hero">
          <div className="teacher-dash-hero-top">
            <span className="teacher-dash-hero-badge"><Sparkles size={14} /> BUGUNIY FOKUS</span>
            <Link to={teacherRoute('/teacher/schedule')} className="teacher-dash-hero-link">Jadvalni oçiş <ArrowRight size={14} /></Link>
          </div>
          {nextLesson ? <div className="teacher-dash-hero-body">
            <div className="teacher-dash-hero-time">
              <Clock size={16} />
              <b>{nextLesson.slot.start_time.slice(0, 5)}</b>
              <span>— {nextLesson.slot.end_time.slice(0, 5)}</span>
            </div>
            <div className="teacher-dash-hero-info">
              <small key="nl-group">KEYINGI DARS</small>
              <h2>{nextLesson.group.name}</h2>
              <p>{nextLesson.group.studentCount} nafar öquvçi · dars jadvali böyiça</p>
            </div>
            <Link className="teacher-dash-hero-cta" to={teacherRoute(`/teacher/groups/${nextLesson.group.id}`)}>Guruhni oçiş <ArrowRight size={15} /></Link>
          </div> : <div className="teacher-dash-hero-body">
            <div className="teacher-dash-hero-time"><CalendarCheck size={18} /><b>Böş</b></div>
            <div className="teacher-dash-hero-info">
              <small>BUGUN</small>
              <h2>Bugun dars belgilanmagan</h2>
              <p>Jadval böyiça bugun maşğulot yöq — rejalaştiriş va tayyorgarlikka vaqt.</p>
            </div>
            <Link className="teacher-dash-hero-cta" to={teacherRoute('/teacher/schedule')}>Haftalik jadval <ArrowRight size={15} /></Link>
          </div>}
          <div className="teacher-dash-hero-progress">
            <div className="teacher-dash-progress-head"><span>Kunlik bajariliş</span><b>{completion}%</b></div>
            <div className="teacher-dash-progress-track"><i style={{ width: `${completion}%` }} /></div>
            <div className="teacher-dash-progress-meta"><span>{doneCount} bajarildi</span><span>{progressCount} jarayonda</span><span>{pendingCount} kutilmoqda</span></div>
          </div>
        </section>

        <section className="teacher-dash-stats">
          <article className="teacher-dash-stat">
            <span className="teacher-dash-stat-icon green"><Users size={18} /></span>
            <div><small>Guruhlarim</small><strong>{stats.groups || '—'}</strong></div>
            <Link to={teacherRoute('/teacher/groups')} aria-label="Guruhlar"><ArrowRight size={15} /></Link>
          </article>
          <article className="teacher-dash-stat">
            <span className="teacher-dash-stat-icon mint"><GraduationCap size={18} /></span>
            <div><small>Öquvçilar</small><strong>{stats.students || '—'}</strong></div>
            <Link to={teacherRoute('/teacher/groups')} aria-label="Öquvçilar"><ArrowRight size={15} /></Link>
          </article>
          <article className="teacher-dash-stat">
            <span className="teacher-dash-stat-icon sky"><CalendarDays size={18} /></span>
            <div><small>Dars / hafta</small><strong>{stats.weekLessons || '—'}</strong></div>
            <Link to={teacherRoute('/teacher/schedule')} aria-label="Jadval"><ArrowRight size={15} /></Link>
          </article>
          <article className="teacher-dash-stat">
            <span className="teacher-dash-stat-icon amber"><NotebookPen size={18} /></span>
            <div><small>Kelgusi mavzu</small><strong>{stats.upcoming || '—'}</strong></div>
            <Link to={teacherRoute('/teacher/journal')} aria-label="Jurnal"><ArrowRight size={15} /></Link>
          </article>
        </section>

        <section className="teacher-dash-tasks">
          <header className="teacher-dash-section-head">
            <div>
              <span className="teacher-dash-eyebrow"><ListChecks size={14} /> BUGUNGI VAZIFALAR</span>
              <h2>Kunlik röyxat</h2>
            </div>
            <div className="teacher-dash-task-filters">
              <span className="is-done">{doneCount} bajarildi</span>
              <span className="is-progress">{progressCount} jarayonda</span>
              <span className="is-pending">{pendingCount} kutilmoqda</span>
            </div>
          </header>
          <ul className="teacher-dash-task-list">
            {tasks.map((task) => <li key={task.id} className={`is-${task.status} priority-${task.priority}`}>
              <button type="button" className="teacher-dash-task-check" aria-label={`${task.title} — holat: ${STATUS_LABEL[task.status]}`} onClick={() => cycleTask(task.id)}>
                {task.status === 'done' ? <CheckCircle2 size={18} /> : <span className="teacher-dash-task-box" />}
              </button>
              <div className="teacher-dash-task-copy">
                <strong>{task.title}</strong>
                <small>{task.detail}</small>
              </div>
              <span className="teacher-dash-task-tag">{task.tag}</span>
              <span className={`teacher-dash-task-priority is-${task.priority}`}>{PRIORITY_LABEL[task.priority]}</span>
              <time>{task.time}</time>
              <span className={`teacher-dash-task-status is-${task.status}`}>{STATUS_LABEL[task.status]}</span>
            </li>)}
          </ul>
        </section>

        <section className="teacher-dash-today-lessons">
          <header className="teacher-dash-section-head">
            <div>
              <span className="teacher-dash-eyebrow"><CalendarDays size={14} /> BUGUNGI DARSLAR</span>
              <h2>Jadval böyiça</h2>
            </div>
            <Link to={teacherRoute('/teacher/schedule')}>Töliq jadval <ArrowRight size={14} /></Link>
          </header>
          {todayLessons.length ? <div className="teacher-dash-lesson-row">
            {todayLessons.map(({ group, slot }, index) => <Link key={`${group.id}-${slot.start_time}-${index}`} to={teacherRoute(`/teacher/groups/${group.id}`)} className="teacher-dash-lesson-card">
              <time><b>{slot.start_time.slice(0, 5)}</b><span>{slot.end_time.slice(0, 5)}</span></time>
              <div><strong>{group.name}</strong><small>{group.studentCount} öquvçi</small></div>
              <ArrowRight size={15} />
            </Link>)}
          </div> : <div className="teacher-dash-lesson-empty">
            <CalendarCheck size={20} />
            <div><strong>Bugun dars yöq</strong><span>Keyingi maşğulotlar jadvalda körsatilgan.</span></div>
          </div>}
        </section>
      </div>

      <aside className="teacher-dash-rail">
        <section className="teacher-dash-rail-card teacher-dash-quick">
          <span className="teacher-dash-eyebrow"><Target size={14} /> TEZKOR HAVOLALAR</span>
          <div className="teacher-dash-quick-grid">
            <Link to={teacherRoute('/teacher/journal')}><span><ClipboardCheck size={17} /></span><b>Jurnal</b></Link>
            <Link to={teacherRoute('/teacher/groups')}><span><BookOpenCheck size={17} /></span><b>Guruhlar</b></Link>
            <Link to={teacherRoute('/teacher/groups')}><span><GraduationCap size={17} /></span><b>Öquvçilar</b></Link>
            <Link to={teacherRoute('/teacher/schedule')}><span><CalendarDays size={17} /></span><b>Jadval</b></Link>
          </div>
        </section>

        <section className="teacher-dash-rail-card">
          <span className="teacher-dash-eyebrow"><Timer size={14} /> KELGUSI MAVZULAR</span>
          {data?.upcomingLessons.length ? <div className="teacher-dash-upcoming">
            {data.upcomingLessons.slice(0, 5).map((lesson) => {
              const date = new Date(`${lesson.lessonDate}T12:00:00`);
              return <Link key={lesson.id} to={teacherRoute(`/teacher/groups/${lesson.groupId}?tab=journal`)} className="teacher-dash-upcoming-item">
                <span className="teacher-dash-upcoming-date"><b>{date.getDate()}</b><small>{MONTHS[date.getMonth()].slice(0, 3)}</small></span>
                <span><strong>{lesson.topic}</strong><small>{lesson.groupName}</small></span>
                <ArrowRight size={14} />
              </Link>;
            })}
          </div> : <div className="teacher-dash-rail-empty">Menejer tomonidan mavzu rejalaştirilmagan.</div>}
        </section>

        <section className="teacher-dash-rail-card teacher-dash-workload">
          <span className="teacher-dash-eyebrow"><Target size={14} /> HAFTALIK YUKLAMA</span>
          <div className="teacher-dash-workload-numbers">
            <div><small>Dars soati</small><b>{stats.weekLessons}</b></div>
            <div><small>Guruh</small><b>{stats.groups}</b></div>
            <div><small>Öquvçi</small><b>{stats.students}</b></div>
          </div>
          <div className="teacher-dash-workload-bar">
            <i style={{ width: `${Math.min(100, stats.weekLessons * 8)}%` }} />
          </div>
          <p>Haftalik dars yuklamasi jadval böyiça hisoblanadi.</p>
        </section>

        <section className="teacher-dash-rail-card teacher-dash-tip">
          <span className="teacher-dash-eyebrow"><Sparkles size={14} /> MASLAHAT</span>
          <p>Jurnalni dars tugagaç darhol töldirişingiz baholarni aniqroq saqlaydi va keyingi darsga tayyorgarlikni osonlaştiradi.</p>
        </section>
      </aside>
    </div>
  </div>;
}
