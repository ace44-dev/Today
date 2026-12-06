import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { CalendarDays, CalendarCheck, ClipboardCheck, House, ListChecks, LogOut, Menu, PanelLeft, Upload, Users, X } from 'lucide-react';
import { getAdminUser, logoutAdmin } from '../services/auth';
import NotificationBell from '../components/NotificationBell';
import { teacherRoute } from './teacherRoutes';
import { isTeacherDemo } from '../services/teacherDemo';
import { seedDemoData } from '../results/demoSeed';
// Eski sahifalar hali shu uslublarga tayanadi; sahifalar yangilangach olib tashlanadi.
import './teacher-shell.css';
import './teacher.css';
import './teacher-ui.css';
import './teacher-design.css';
import './tp.css';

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
const COLLAPSE_KEY = 'teacher_sidebar_collapsed';

export default function TeacherLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = getAdminUser();
  const [menuOpen, setMenuOpen] = useState(false);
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

  function closeMenu() { setMenuOpen(false); }
  function toggleCollapsed() {
    setCollapsed((value) => {
      localStorage.setItem(COLLAPSE_KEY, value ? '0' : '1');
      return !value;
    });
  }
  function signOut() { logoutAdmin(); navigate('/login', { replace: true }); }

  return <div className={`tp-app ${collapsed ? 'is-collapsed' : ''}`}>
    {menuOpen && <button type="button" aria-label="Menyuni yopish" className="tp-scrim" onClick={closeMenu} />}
    <aside className={`tp-side ${menuOpen ? 'is-open' : ''}`}>
      <NavLink to={teacherRoute('/teacher/today')} className="tp-brand" onClick={closeMenu} title="Today Ta’lim">
        <span className="tp-brand-mark" aria-hidden="true">T</span>
        <span className="tp-brand-copy"><b>Today Ta’lim</b><small>O‘qituvchi paneli</small></span>
      </NavLink>
      <nav className="tp-nav" aria-label="O‘qituvchi bo‘limlari">
        {navigation.map((section) => <div key={section.title} style={{ display: 'contents' }}>
          <div className="tp-nav-label">{section.title}</div>
          {section.items.map(({ label, path, Icon }) => <NavLink key={path} to={teacherRoute(path)} onClick={closeMenu} title={label} className={({ isActive }) => `tp-nav-link ${(sectionPath ? sectionPath === path : isActive) ? 'active' : ''}`}>
            <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
          </NavLink>)}
        </div>)}
      </nav>
      <div className="tp-side-foot">
        <NavLink to={teacherRoute('/teacher/profile')} className="tp-user" onClick={closeMenu} title="Profil">
          <span className="tp-user-avatar">{initials}</span>
          <span className="tp-user-copy"><b>{user?.fullName ?? 'O‘qituvchi'}</b><small>Profil</small></span>
        </NavLink>
        <button type="button" className="tp-icon-btn" onClick={signOut} title="Chiqish" aria-label="Chiqish"><LogOut size={17} strokeWidth={1.8} /></button>
      </div>
    </aside>

    <div className="tp-content">
      <header className="tp-topbar">
        <button type="button" className="tp-icon-btn tp-collapse-btn" aria-label={collapsed ? 'Menyuni kengaytirish' : 'Menyuni yig‘ish'} onClick={toggleCollapsed}><PanelLeft size={18} /></button>
        <button type="button" className="tp-icon-btn tp-menu-btn" aria-label={menuOpen ? 'Menyuni yopish' : 'Menyuni ochish'} onClick={() => setMenuOpen((open) => !open)}>{menuOpen ? <X size={19} /> : <Menu size={19} />}</button>
        <div className="tp-topbar-end"><NotificationBell tasksHref={teacherRoute('/teacher/tasks')} /></div>
      </header>
      <main className="tp-main"><Outlet /></main>
    </div>
  </div>;
}
