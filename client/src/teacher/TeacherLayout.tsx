import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { CalendarCheck, CalendarDays, CalendarRange, ClipboardCheck, GraduationCap, House, ListChecks, LogOut, PanelLeftClose, PanelLeftOpen, Upload, Users } from 'lucide-react';
import { getAdminUser, logoutAdmin } from '../services/auth';
import NotificationBell from '../components/NotificationBell';
import { teacherRoute } from './teacherRoutes';
import { isTeacherDemo } from '../services/teacherDemo';
import { seedDemoData } from '../results/demoSeed';
import '../admin/manager-shell.css';
import '../admin/manager-glass.css';
// Eski sahifalar hali shu uslublarga tayanadi; sahifalar yangilangach olib tashlanadi.
import './teacher-shell.css';
import './teacher.css';
import './teacher-ui.css';
import './teacher-design.css';
import './tp.css';
import './teacher-mg.css';

const navigation = [
  { title: 'Asosiy', items: [
    { label: 'Bugun', path: '/teacher/today', Icon: House },
    { label: 'Dars jadvali', path: '/teacher/schedule', Icon: CalendarDays },
    { label: 'Guruhlarim', path: '/teacher/groups', Icon: Users },
    { label: 'Jurnal', path: '/teacher/journal', Icon: ClipboardCheck },
  ] },
  { title: 'Ish', items: [
    { label: 'Vazifalar', path: '/teacher/tasks', Icon: ListChecks },
    { label: 'Natijalar', path: '/teacher/results', Icon: Upload },
    { label: 'Tadbirlar', path: '/teacher/events', Icon: CalendarCheck },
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
  const initials = user?.fullName.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase() || 'U';
  const sectionPath = location.pathname.includes('/groups/') ? '/teacher/journal' : null;

  useEffect(() => {
    // Dev demo: tadbir, natija va murojaatlar (localStorage) bir marta namuna bilan to'ldiriladi.
    if (user && isTeacherDemo() && !localStorage.getItem('teacher_demo_seeded')) {
      localStorage.setItem('teacher_demo_seeded', '1');
      seedDemoData(user.id, user.fullName);
    }
  }, [user]);

  function toggleCollapsed() {
    setCollapsed((value) => {
      localStorage.setItem(COLLAPSE_KEY, value ? '0' : '1');
      return !value;
    });
  }
  function signOut() { logoutAdmin(); navigate('/login', { replace: true }); }

  const flat = navigation.flatMap((section) => section.items);
  const extra = [{ label: 'Profil', path: '/teacher/profile' }, { label: 'O‘quvchi', path: '/teacher/students' }, { label: 'KPI', path: '/teacher/kpi' }];
  const here = location.pathname.replace(/^\/teacher/, '') || '/';
  const currentLabel = [...flat, ...extra].find((item) => here.startsWith(item.path.replace(/^\/teacher/, '')))?.label ?? 'Bugun';

  return <div className={`mg-app mg-t-glass tp-skin${collapsed ? ' is-collapsed' : ''}`}>
    <aside className="mg-sidebar">
      <NavLink to={teacherRoute('/teacher/today')} className="mg-brand" title="Today Ta’lim">
        <span className="mg-brand-mark"><GraduationCap size={22} /></span>
        <span><b>Today Ta’lim</b><small>O‘QITUVCHI PANELI</small></span>
      </NavLink>
      <nav className="mg-nav" aria-label="O‘qituvchi bo‘limlari">
        {navigation.map((section) => <div key={section.title} className="mg-nav-group">
          <div className="mg-nav-title">{section.title.toUpperCase()}</div>
          {section.items.map(({ label, path, Icon }) => <NavLink key={path} to={teacherRoute(path)} title={label} className={({ isActive }) => `mg-nav-link${(sectionPath ? sectionPath === path : isActive) ? ' is-active' : ''}`}>
            <Icon size={20} /><span>{label}</span>
          </NavLink>)}
        </div>)}
      </nav>
      <div className="mg-side-foot">
        <div className="mg-user">
          <NavLink to={teacherRoute('/teacher/profile')} className="mg-user-link" title="Profil">
            <div className="mg-avatar">{initials}</div>
            <div><b>{user?.fullName ?? 'O‘qituvchi'}</b><small>Profil</small></div>
          </NavLink>
          <button type="button" title="Chiqish" aria-label="Chiqish" className="mg-user-exit" onClick={signOut}><LogOut size={18} /></button>
        </div>
      </div>
    </aside>

    <main className="mg-main">
      <header className="mg-topbar">
        <div className="mg-topbar-left">
          <button type="button" className="mg-collapse" aria-label={collapsed ? 'Yon menyuni ochish' : 'Yon menyuni yopish'} aria-expanded={!collapsed} title={collapsed ? 'Yon menyuni ochish' : 'Yon menyuni yopish'} onClick={toggleCollapsed}>
            {collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
          </button>
          <div><span className="mg-topbar-label">O‘qituvchi paneli</span><h1>{currentLabel}</h1></div>
        </div>
        <div className="mg-topbar-right">
          <span className="mg-date"><CalendarRange size={16} />{todayLabel()}</span>
          <NotificationBell tasksHref={teacherRoute('/teacher/tasks')} />
          <span className="mg-role"><i />O‘qituvchi</span>
        </div>
      </header>
      <section className="mg-content"><Outlet /></section>
    </main>
  </div>;
}
