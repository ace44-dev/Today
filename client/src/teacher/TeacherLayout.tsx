import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BookOpenCheck, CalendarCheck, ClipboardList, CalendarDays, CalendarRange, ClipboardCheck, GraduationCap, House, ListChecks, PanelLeftClose, RotateCcw, PanelLeftOpen, Upload, Users, MessageSquarePlus, Landmark, Trophy } from 'lucide-react';
import { getAdminUser, logoutAdmin } from '../services/auth';
import UserBlock from '../components/UserBlock';
import NotificationBell from '../components/NotificationBell';
import HeaderMonthStats from '../components/HeaderMonthStats';
import KpiPill from '../results/KpiPill';
import { teacherRoute } from './teacherRoutes';
import '../admin/manager-shell.css';
import '../admin/manager-glass.css';
// Eski sahifalar hali shu uslublarga tayanadi; sahifalar yangilangach olib tashlanadi.
import './teacher-shell.css';
import './teacher.css';
import SectionTabs from '../components/SectionTabs';
import { activeTabs, inGroup, mergeNav, type NavMerge } from '../components/navTabs';
import './teacher-ui.css';
import './teacher-design.css';
import './tp.css';
import './teacher-mg.css';

const navigation = [
  { title: 'Asosiy', items: [
    { label: 'Bugun', path: '/teacher/today', Icon: House },
    { label: 'Dars jadvali', path: '/teacher/schedule', Icon: CalendarDays },
    { label: 'Guruhlarim', path: '/teacher/groups', Icon: Users },
    { label: 'Tugatilgan guruhlar', path: '/teacher/ended', Icon: GraduationCap },
    { label: 'Jurnal', path: '/teacher/journal', Icon: ClipboardCheck },
  ] },
  { title: 'Iş', items: [
    { label: 'Vazifalar', path: '/teacher/tasks', Icon: ListChecks },
    { label: 'Kurs rejasi', path: '/teacher/course-plan', Icon: BookOpenCheck },
    { label: 'Haftalik sörovnoma', path: '/teacher/weekly-review', Icon: ClipboardList },
    { label: 'Natijalar', path: '/teacher/results', Icon: Upload },
    { label: 'Qayta ötiş', path: '/teacher/retakes', Icon: RotateCcw },
    { label: 'Reyting', path: '/teacher/rating', Icon: Trophy },
    { label: 'Tadbirlar', path: '/teacher/events', Icon: CalendarCheck },
    { label: 'Murojaatlar', path: '/teacher/tickets', Icon: MessageSquarePlus },
    { label: 'Avans / Qarz', path: '/teacher/credit', Icon: Landmark },
  ] },
];
const COLLAPSE_KEY = 'mg-collapsed';
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const todayLabel = () => {
  const now = new Date();
  return `${now.getDate()} ${MONTHS[now.getMonth()]}, ${now.getFullYear()}`;
};

export default function TeacherLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = getAdminUser();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1');
  const sectionPath = location.pathname.includes('/groups/') ? '/teacher/journal' : null;

  function toggleCollapsed() {
    setCollapsed((value) => {
      localStorage.setItem(COLLAPSE_KEY, value ? '0' : '1');
      return !value;
    });
  }
  function signOut() { logoutAdmin(true); navigate('/login', { replace: true }); }

  // Bir ma'noli sahifalar bitta bandda: guruhlar (faol va tugatilgan), natijalar va qayta o'tish.
  const merge: NavMerge[] = [
    { label: 'Guruhlarim', paths: ['/teacher/groups', '/teacher/ended'], tabLabels: { '/teacher/groups': 'Faol guruhlar' } },
  ];
  const sections = navigation.map((section) => ({ ...section, items: mergeNav(section.items, merge, teacherRoute) }));
  const tabsNow = sectionPath ? null : activeTabs(sections.flatMap((section) => section.items), location.pathname);
  const flat = navigation.flatMap((section) => section.items);
  const extra = [{ label: 'Profil', path: '/teacher/profile' }, { label: 'Öquvçi', path: '/teacher/students' }, { label: 'KPI', path: '/teacher/kpi' }];
  const here = location.pathname.replace(/^\/teacher/, '') || '/';
  const currentLabel = [...flat, ...extra].find((item) => here.startsWith(item.path.replace(/^\/teacher/, '')))?.label ?? 'Bugun';

  return <div className={`mg-app mg-t-glass tp-skin${collapsed ? ' is-collapsed' : ''}`}>
    <aside className="mg-sidebar">
      <NavLink to={teacherRoute('/teacher/today')} className="mg-brand" title="Today Ta’lim">
        <span className="mg-brand-mark"><GraduationCap size={22} /></span>
        <span><b>Today Ta’lim</b><small>ÖQITUVÇI PANELI</small></span>
      </NavLink>
      <nav className="mg-nav" aria-label="Öqituvçi bölimlari">
        {sections.map((section) => <div key={section.title} className="mg-nav-group">
          <div className="mg-nav-title">{section.title.toUpperCase()}</div>
          {section.items.map(({ label, path, Icon, tabs }) => <NavLink key={path} to={teacherRoute(path)} title={label} className={({ isActive }) => `mg-nav-link${(sectionPath ? sectionPath === path : isActive || inGroup({ tabs }, location.pathname)) ? ' is-active' : ''}`}>
            <Icon size={20} /><span>{label}</span>
          </NavLink>)}
        </div>)}
      </nav>
      <div className="mg-side-foot">
        <UserBlock name={user?.fullName ?? 'Öqituvçi'} roleLabel="Öqituvçi" onLogout={signOut} />
      </div>
    </aside>

    <main className="mg-main">
      <header className="mg-topbar">
        <div className="mg-topbar-left">
          <button type="button" className="mg-collapse" aria-label={collapsed ? 'Yon menyuni oçiş' : 'Yon menyuni yopiş'} aria-expanded={!collapsed} title={collapsed ? 'Yon menyuni oçiş' : 'Yon menyuni yopiş'} onClick={toggleCollapsed}>
            {collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
          </button>
          <div><span className="mg-topbar-label">Öqituvçi paneli</span><h1>{currentLabel}</h1></div>
        </div>
        <div className="mg-topbar-right">
          <HeaderMonthStats />
          <span className="mg-date"><CalendarRange size={16} />{todayLabel()}</span>
          <KpiPill />
          <NotificationBell tasksHref={teacherRoute('/teacher/tasks')} />
          <span className="mg-role"><i />Öqituvçi</span>
        </div>
      </header>
      <section className="mg-content"><SectionTabs tabs={tabsNow} /><Outlet /></section>
    </main>
  </div>;
}
