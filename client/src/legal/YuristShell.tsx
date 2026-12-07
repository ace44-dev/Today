import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ClipboardCheck, ExternalLink, Gavel, LayoutDashboard, LogOut, Menu, MessageSquare, Scale, Users } from 'lucide-react';
import NotificationBell from '../components/NotificationBell';
import { getAdminUser, getUserRole, logoutAdmin } from '../services/auth';
import { isModuleSubdomain, moduleUrl, panelModuleFor } from '../services/subdomains';
import './legal.css';

const ROLE_LABEL = { yurist: 'Yurist', superadmin: 'Superadmin', manager: 'Menejer' } as const;
const ICON = { size: 18, strokeWidth: 1.75 } as const;

/** Yuridik bo'lim kabineti: `yurist.` subdomenida ildizdan, asosiy saytda `/yurist` ostida. */
export default function YuristShell() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [navOpen, setNavOpen] = useState(false);
  const user = getAdminUser();
  const onSubdomain = isModuleSubdomain('yurist');
  const base = onSubdomain ? '' : '/yurist';
  const roleLabel = user && user.role in ROLE_LABEL ? ROLE_LABEL[user.role as keyof typeof ROLE_LABEL] : 'Xodim';
  const items = [
    { label: 'Bugun', path: base || '/', icon: LayoutDashboard, end: true },
    { label: 'Shikoyatlar', path: `${base}/cases`, icon: Gavel, end: false },
    { label: 'Qarzdorlar', path: `${base}/debtors`, icon: Users, end: false },
    { label: 'Xabarlar', path: `${base}/messages`, icon: MessageSquare, end: false },
    { label: 'Vazifalar', path: `${base}/tasks`, icon: ClipboardCheck, end: false },
  ];
  const current = items.find((item) => (item.end ? pathname.replace(/\/$/, '') === item.path.replace(/\/$/, '') : pathname.startsWith(item.path)));

  useEffect(() => { setNavOpen(false); }, [pathname]);

  return (
    <div className={`ly-app${navOpen ? ' is-nav-open' : ''}`}>
      <aside className="ly-sidebar" aria-label="Asosiy menyu">
        <a href={base || '/'} className="ly-brand">
          <span className="ly-brand-mark"><Scale size={18} strokeWidth={1.75} /></span>
          <span><b>Today Ta’lim</b><small>Yuridik bo‘lim</small></span>
        </a>
        <nav className="ly-nav">
          <div className="ly-nav-title">Ish stoli</div>
          {items.map(({ label, path, icon: Icon, end }) => (
            <NavLink key={path} to={path} end={end} className={({ isActive }) => `ly-nav-link${isActive ? ' is-active' : ''}`}>
              <Icon {...ICON} /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="ly-side-foot">
          {user?.role !== 'yurist' && (
            <a className="ly-side-btn" href={moduleUrl(panelModuleFor(getUserRole()), '/')}><ExternalLink {...ICON} /> Admin paneliga qaytish</a>
          )}
          <button type="button" className="ly-side-btn" onClick={() => { logoutAdmin(); navigate('/login', { replace: true }); }}><LogOut {...ICON} /> Chiqish</button>
          <div className="ly-user">
            <span className="ly-avatar" aria-hidden="true">{(user?.fullName ?? 'Y').charAt(0).toUpperCase()}</span>
            <span><b>{user?.fullName ?? roleLabel}</b><small>{roleLabel}</small></span>
          </div>
        </div>
      </aside>
      <div className="ly-scrim" onClick={() => setNavOpen(false)} />
      <div className="ly-main">
        <header className="ly-topbar">
          <button type="button" className="ly-menu-btn" aria-label="Menyuni ochish" aria-expanded={navOpen} onClick={() => setNavOpen((v) => !v)}><Menu size={18} strokeWidth={1.75} /></button>
          <div className="ly-topbar-title"><span>Yuridik bo‘lim</span><i>/</i><b>{current?.label ?? 'Yuridik bo‘lim'}</b></div>
          <div className="ly-topbar-end"><NotificationBell tasksHref={`${base}/tasks`} /></div>
        </header>
        <main className="ly-content"><Outlet /></main>
      </div>
    </div>
  );
}
