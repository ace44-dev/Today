import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BookOpenCheck, CalendarDays, CalendarCheck, ClipboardCheck, GraduationCap, ListChecks, LogOut, Menu, MessageSquare, Upload, UserRound, Users, X } from 'lucide-react';
import { getAdminUser, logoutAdmin } from '../services/auth';
import NotificationBell from '../components/NotificationBell';
import { teacherRoute } from './teacherRoutes';
import './teacher-shell.css';
import './teacher.css';

const navigation = [
  { label: 'Dars jadvali', path: '/teacher/schedule', Icon: CalendarDays },
  { label: 'Guruhlarim', path: '/teacher/groups', Icon: Users },
  { label: 'Jurnal', path: '/teacher/journal', Icon: ClipboardCheck },
  { label: 'O‘quvchilar', path: '/teacher/students', Icon: GraduationCap },
  { label: 'Vazifalar', path: '/teacher/tasks', Icon: ListChecks },
  { label: 'Natijalar', path: '/teacher/results', Icon: Upload },
  { label: 'Tadbirlar', path: '/teacher/events', Icon: CalendarCheck },
  { label: 'Xabarlar', path: '/teacher/messages', Icon: MessageSquare },
  { label: 'Profil', path: '/teacher/profile', Icon: UserRound },
];

export default function TeacherLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = getAdminUser();
  const [menuOpen, setMenuOpen] = useState(false);
  const initials = user?.fullName.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase() || 'U';
  const groupSection = location.pathname.includes('/groups/') ? new URLSearchParams(location.search).get('tab') : null;
  const sectionPath = groupSection === 'journal' ? '/teacher/journal' : groupSection === 'students' ? '/teacher/students' : groupSection === 'plans' ? '/teacher/schedule' : null;
  const currentPage = (sectionPath && navigation.find((item) => item.path === sectionPath)?.label)
    ?? navigation.find((item) => location.pathname.startsWith(teacherRoute(item.path)))?.label
    ?? 'Guruh';

  function closeMenu() { setMenuOpen(false); }

  return <div className="teacher-app-shell">
    {menuOpen && <button type="button" aria-label="Menyuni yopish" className="teacher-sidebar-scrim" onClick={closeMenu} />}
    <aside className={`teacher-sidebar ${menuOpen ? 'is-open' : ''}`}>
      <NavLink to={teacherRoute('/teacher/groups')} className="teacher-sidebar-brand" onClick={closeMenu}>
        <span className="teacher-sidebar-mark"><BookOpenCheck size={21} /></span>
        <span><b>TODAY <i>TA’LIM</i></b><small>ROZIY MAKTABI</small></span>
      </NavLink>
      <div className="teacher-sidebar-section-label">O‘QITUVCHI ISH JOYI</div>
      <nav className="teacher-sidebar-nav" aria-label="O‘qituvchi bo‘limlari">
        {navigation.map(({ label, path, Icon }) => <NavLink key={path} to={teacherRoute(path)} onClick={closeMenu} className={({ isActive }) => `teacher-sidebar-link ${(sectionPath ? sectionPath === path : isActive) ? 'active' : ''}`}>
          <Icon size={18} strokeWidth={1.8} /><span>{label}</span>{label === 'Jurnal' && <i className="teacher-nav-dot" />}
        </NavLink>)}
      </nav>
      <div className="teacher-sidebar-spacer" />
      <div className="teacher-sidebar-school"><span className="teacher-school-symbol">R</span><span><small>MAKTAB</small><b>Roziy</b></span><span className="teacher-school-status" title="Faol maktab" /></div>
      <div className="teacher-sidebar-user"><span className="teacher-user-avatar">{initials}</span><span className="teacher-user-copy"><b>{user?.fullName ?? 'O‘qituvchi'}</b><small>O‘qituvchi</small></span><button type="button" aria-label="Tizimdan chiqish" title="Chiqish" onClick={() => { logoutAdmin(); navigate('/login', { replace: true }); }}><LogOut size={17} /></button></div>
    </aside>

    <div className="teacher-app-content">
      <header className="teacher-app-topbar">
        <div className="teacher-topbar-left"><button type="button" className="teacher-menu-toggle" aria-label={menuOpen ? 'Menyuni yopish' : 'Menyuni ochish'} onClick={() => setMenuOpen((open) => !open)}>{menuOpen ? <X size={19} /> : <Menu size={19} />}</button><div className="teacher-breadcrumb"><span>O‘QITUVCHI</span><b>/</b><strong>{currentPage}</strong></div></div>
        <div className="teacher-topbar-user"><NotificationBell tasksHref={teacherRoute('/teacher/tasks')} /><span className="teacher-live-dot" /><span>{user?.fullName ?? 'O‘qituvchi'}</span></div>
      </header>
      <main className="teacher-main"><Outlet /></main>
      <footer className="teacher-app-footer"><span>TODAY TA’LIM</span><i /> Dars, rivojlanish va natija</footer>
    </div>
  </div>;
}
