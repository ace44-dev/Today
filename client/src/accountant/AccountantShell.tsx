import { useState } from 'react';
import AvatarFace from '../components/AvatarFace';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { CalendarClock, CalendarRange, ExternalLink, Handshake, LayoutDashboard, LogOut, PanelLeftClose, PanelLeftOpen, Wallet } from 'lucide-react';
import NotificationBell from '../components/NotificationBell';
import { getAdminUser, getUserRole, logoutAdmin } from '../services/auth';
import { isModuleSubdomain, moduleUrl, panelModuleFor } from '../services/subdomains';
import '../admin/manager-shell.css';
import '../admin/manager-glass.css';

const ROLE_LABEL = { accountant: 'Buxgalter', superadmin: 'Superadmin' } as const;
const COLLAPSE_KEY = 'mg-collapsed';
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const todayLabel = () => {
  const now = new Date();
  return `${now.getDate()} ${MONTHS[now.getMonth()]}, ${now.getFullYear()}`;
};

/**
 * Buxgalter kabineti: menejer paneli bilan bir xil qobiq (mg- tizimi).
 * `accountant.` subdomenida ildizdan, asosiy saytda `/accountant` ostida ishlaydi.
 */
export default function AccountantShell() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1');
  const user = getAdminUser();
  const base = isModuleSubdomain('accountant') ? '' : '/accountant';
  const items = [
    { label: 'Bugun', path: base || '/', icon: LayoutDashboard, end: true },
    { label: 'Suhbat', path: `${base}/deals`, icon: Handshake, end: false },
    { label: 'Birinchi oy', path: `${base}/first-month`, icon: CalendarClock, end: false },
    { label: 'Moliya', path: `${base}/finance`, icon: Wallet, end: false },
  ];
  const current = items.find((item) => (item.end ? pathname.replace(/\/$/, '') === item.path.replace(/\/$/, '') : pathname.startsWith(item.path)));
  const roleLabel = user && user.role in ROLE_LABEL ? ROLE_LABEL[user.role as keyof typeof ROLE_LABEL] : 'Xodim';

  return (
    <div className={`mg-app mg-t-glass${collapsed ? ' is-collapsed' : ''}`}>
      <aside className="mg-sidebar">
        <a href={base || '/'} className="mg-brand" title="Today Ta’lim — Moliya">
          <span className="mg-brand-mark"><Wallet size={22} /></span>
          <span>
            <b>Today Ta’lim</b>
            <small>MOLIYA</small>
          </span>
        </a>

        <nav className="mg-nav" aria-label="Buxgalter menyusi">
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
            <div className="mg-avatar"><AvatarFace fallback={(user?.fullName ?? 'B').charAt(0).toUpperCase()} /></div>
            <div>
              <b>{user?.fullName ?? roleLabel}</b>
              <small>{roleLabel}</small>
            </div>
            <button type="button" title="Chiqish" aria-label="Chiqish" className="mg-user-exit" onClick={() => { logoutAdmin(true); navigate('/login', { replace: true }); }}>
              <LogOut size={18} />
            </button>
          </div>
          {user?.role === 'superadmin' && (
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
              <span className="mg-topbar-label">Moliya</span>
              <h1>{current?.label ?? 'Moliya'}</h1>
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
