import { useState } from 'react';
import AvatarFace from '../components/AvatarFace'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  CalendarRange,
  ExternalLink,
  Gavel,
  LayoutDashboard,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Scale,
  Users,
} from 'lucide-react';
import NotificationBell from '../components/NotificationBell';
import { getAdminUser, getUserRole, logoutAdmin } from '../services/auth';
import { isModuleSubdomain, moduleUrl, panelModuleFor } from '../services/subdomains';
import '../admin/manager-shell.css';
import '../admin/manager-glass.css';
import './legal.css';

const ROLE_LABEL = { yurist: 'Yurist', superadmin: 'Superadmin', manager: 'Menejer' } as const;
const COLLAPSE_KEY = 'mg-collapsed';
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const todayLabel = () => {
  const now = new Date();
  return `${now.getDate()} ${MONTHS[now.getMonth()]}, ${now.getFullYear()}`;
};

/**
 * Yuridik bo'lim kabineti: menejer paneli bilan bir xil qobiq (mg- tizimi: shisha yon panel, topbar).
 * `yurist.` subdomenida ildizdan, asosiy saytda `/yurist` ostida ishlaydi.
 */
export default function YuristShell() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1');
  const user = getAdminUser();
  const onSubdomain = isModuleSubdomain('yurist');
  const base = onSubdomain ? '' : '/yurist';
  const roleLabel = user && user.role in ROLE_LABEL ? ROLE_LABEL[user.role as keyof typeof ROLE_LABEL] : 'Xodim';
  const items = [
    { label: 'Bugun', path: base || '/', icon: LayoutDashboard, end: true },
    { label: 'Shikoyatlar', path: `${base}/cases`, icon: Gavel, end: false },
    { label: 'Qarzdorlar', path: `${base}/debtors`, icon: Users, end: false },
  ];
  const current = items.find((item) => (item.end ? pathname.replace(/\/$/, '') === item.path.replace(/\/$/, '') : pathname.startsWith(item.path)));

  return (
    <div className={`mg-app mg-t-glass mg-t-legal${collapsed ? ' is-collapsed' : ''}`}>
      <aside className="mg-sidebar">
        <a href={base || '/'} className="mg-brand" title="Today Ta’lim — Yuridik bo‘lim">
          <span className="mg-brand-mark"><Scale size={22} /></span>
          <span>
            <b>Today Ta’lim</b>
            <small>YURIDIK BO‘LIM</small>
          </span>
        </a>

        <nav className="mg-nav" aria-label="Yuridik bo‘lim menyusi">
          <div className="mg-nav-group">
            <div className="mg-nav-title">ISH STOLI</div>
            {items.map(({ label, path, icon: Icon, end }) => (
              <NavLink key={path} to={path} end={end} title={label} className={({ isActive }) => `mg-nav-link${isActive ? ' is-active' : ''}`}>
                <Icon size={20} />
                <span>{label}</span>
              </NavLink>
            ))}
          </div>
        </nav>

        <div className="mg-side-foot">
          <div className="mg-user">
            <div className="mg-avatar"><AvatarFace fallback={(user?.fullName ?? 'Y').charAt(0).toUpperCase()} /></div>
            <div>
              <b>{user?.fullName ?? roleLabel}</b>
              <small>{roleLabel}</small>
            </div>
            <button type="button" title="Chiqish" aria-label="Chiqish" className="mg-user-exit" onClick={() => { logoutAdmin(true); navigate('/login', { replace: true }); }}>
              <LogOut size={18} />
            </button>
          </div>
          {user?.role !== 'yurist' && (
            <a className="mg-side-btn" href={moduleUrl(panelModuleFor(getUserRole()), '/')} title="Admin paneliga qaytish">
              <ExternalLink size={18} />
              <span>Admin paneliga qaytish</span>
            </a>
          )}
        </div>
      </aside>

      <main className="mg-main">
        <header className="mg-topbar">
          <div className="mg-topbar-left">
            <button
              type="button"
              className="mg-collapse"
              aria-label={collapsed ? 'Yon menyuni ochish' : 'Yon menyuni yopish'}
              aria-expanded={!collapsed}
              title={collapsed ? 'Yon menyuni ochish' : 'Yon menyuni yopish'}
              onClick={() => setCollapsed((value) => { localStorage.setItem(COLLAPSE_KEY, value ? '0' : '1'); return !value; })}
            >
              {collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
            </button>
            <div>
              <span className="mg-topbar-label">Yuridik bo‘lim</span>
              <h1>{current?.label ?? 'Yuridik bo‘lim'}</h1>
            </div>
          </div>
          <div className="mg-topbar-right">
            <span className="mg-date"><CalendarRange size={16} />{todayLabel()}</span>
            <NotificationBell />
            <span className="mg-role"><i />{roleLabel}</span>
          </div>
        </header>

        <section className="mg-content">
          <Outlet />
        </section>
      </main>
    </div>
  );
}
