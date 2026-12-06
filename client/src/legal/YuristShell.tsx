import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { ClipboardCheck, ExternalLink, Gavel, GraduationCap, LayoutDashboard, MessageSquare, Users } from 'lucide-react';
import NotificationBell from '../components/NotificationBell';
import { getAdminUser, getUserRole, logoutAdmin } from '../services/auth';
import { isModuleSubdomain, moduleUrl, panelModuleFor } from '../services/subdomains';

const ROLE_LABEL = { yurist: 'Yurist', superadmin: 'Superadmin', manager: 'Menejer' } as const;

/** Yuridik bo'lim kabineti: `yurist.` subdomenida ildizdan, asosiy saytda `/yurist` ostida. */
export default function YuristShell() {
  const navigate = useNavigate();
  const user = getAdminUser();
  const onSubdomain = isModuleSubdomain('yurist');
  const base = onSubdomain ? '' : '/yurist';
  const roleLabel = user && user.role in ROLE_LABEL ? ROLE_LABEL[user.role as keyof typeof ROLE_LABEL] : 'Xodim';
  const items = [
    { label: 'Umumiy ko‘rinish', path: base || '/', icon: LayoutDashboard, end: true },
    { label: 'Shikoyatlar', path: `${base}/cases`, icon: Gavel, end: false },
    { label: 'Qarzdorlar', path: `${base}/debtors`, icon: Users, end: false },
    { label: 'Xabarlar', path: `${base}/messages`, icon: MessageSquare, end: false },
    { label: 'Vazifalar', path: `${base}/tasks`, icon: ClipboardCheck, end: false },
  ];

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <a href={base || '/'} className="admin-brand">
          <span className="admin-brand-icon"><GraduationCap size={25} /></span>
          <span><strong>Today Ta’lim</strong><small>YURIDIK BO‘LIM</small></span>
        </a>
        <nav className="admin-nav">
          <div className="admin-menu-title">YURIDIK</div>
          {items.map(({ label, path, icon: Icon, end }) => (
            <NavLink key={path} to={path} end={end} className={({ isActive }) => `admin-nav-link ${isActive ? 'active' : ''}`}>
              <Icon size={19} /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="admin-sidebar-bottom">
          <div className="admin-profile">
            <div className="admin-avatar">{(user?.fullName ?? 'Y').charAt(0).toUpperCase()}</div>
            <div><strong>{user?.fullName ?? roleLabel}</strong><small>{roleLabel}</small></div>
          </div>
          {user?.role !== 'yurist' && (
            <a className="admin-site-link" href={moduleUrl(panelModuleFor(getUserRole()), '/')}><ExternalLink size={16} /> Admin paneliga qaytish</a>
          )}
          <button type="button" className="admin-site-link" onClick={() => { logoutAdmin(); navigate('/login', { replace: true }); }}>Chiqish</button>
        </div>
      </aside>
      <main className="admin-main">
        <header className="admin-topbar">
          <div><span className="admin-topbar-label">TODAY TA’LIM MARKAZI</span><h1>Yuridik bo‘lim</h1></div>
          <span className="admin-status"><NotificationBell tasksHref={`${base}/tasks`} /><span />{roleLabel}</span>
        </header>
        <section className="admin-content"><Outlet /></section>
      </main>
    </div>
  );
}
