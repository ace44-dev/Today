import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { CalendarRange, ExternalLink, GraduationCap, Hourglass, Link2, PanelLeftClose, PanelLeftOpen, PhoneCall, MessageSquarePlus, Landmark, UserRound, ClipboardCheck } from 'lucide-react';
import NotificationBell from '../components/NotificationBell';
import HeaderMonthStats from '../components/HeaderMonthStats';
import KpiPill from '../results/KpiPill';
import { getAdminUser, getUserRole, logoutAdmin } from '../services/auth';
import UserBlock from '../components/UserBlock';
import { isModuleSubdomain, moduleUrl, panelModuleFor } from '../services/subdomains';
import '../admin/manager-shell.css';
import '../admin/manager-glass.css';

const ROLE_LABEL = { sales: 'Sotuv menejeri', superadmin: 'Yoshulli' } as const;
const COLLAPSE_KEY = 'mg-collapsed';
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const todayLabel = () => {
  const now = new Date();
  return `${now.getDate()} ${MONTHS[now.getMonth()]}, ${now.getFullYear()}`;
};

/**
 * Sotuv bo'limi kabineti: menejer paneli bilan bir xil qobiq (mg- tizimi).
 * `sotuv.` subdomenida ildizdan, asosiy saytda `/sotuv` ostida ishlaydi.
 */
export default function SalesShell() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1');
  const user = getAdminUser();
  const base = isModuleSubdomain('sotuv') ? '' : '/sotuv';
  const items = [
    { label: 'Leadlar (arizalar)', path: base || '/', icon: PhoneCall, end: true },
    { label: 'Reklama havolalari', path: `${base}/campaigns`, icon: Link2 },
    { label: 'Kutilayotgan guruhlar', path: `${base}/waiting-groups`, icon: Hourglass },
    { label: 'Vazifalar', path: `${base}/tasks`, icon: ClipboardCheck },
    { label: 'Murojaatlar', path: `${base}/tickets`, icon: MessageSquarePlus },
    { label: 'Avans / Qarz', path: `${base}/credit`, icon: Landmark },
    { label: 'Profil', path: `${base}/profile`, icon: UserRound },
  ];
  const current = items.find((item) => (item.end ? pathname.replace(/\/$/, '') === item.path.replace(/\/$/, '') : pathname.startsWith(item.path)));
  const roleLabel = user && user.role in ROLE_LABEL ? ROLE_LABEL[user.role as keyof typeof ROLE_LABEL] : 'Xodim';

  return (
    <div className={`mg-app mg-t-glass${collapsed ? ' is-collapsed' : ''}`}>
      <aside className="mg-sidebar">
        <a href={base || '/'} className="mg-brand" title="Today Ta’lim — Sotuv">
          <span className="mg-brand-mark"><GraduationCap size={22} /></span>
          <span>
            <b>Today Ta’lim</b>
            <small>SOTUV</small>
          </span>
        </a>

        <nav className="mg-nav" aria-label="Sotuv menyusi">
          <div className="mg-nav-group">
            <div className="mg-nav-title">IŞ STOLI</div>
            {items.map(({ label, path, icon: Icon, end }) => (
              <NavLink key={path} to={path} end={end} title={label} className={({ isActive }) => `mg-nav-link${isActive ? ' is-active' : ''}`}>
                <Icon size={20} />
                <span>{label}</span>
              </NavLink>
            ))}
          </div>
        </nav>

        <div className="mg-side-foot">
          <UserBlock name={user?.fullName ?? roleLabel} roleLabel={roleLabel} onLogout={() => { logoutAdmin(true); navigate('/login', { replace: true }); }} />
          {user?.role === 'superadmin' && (
            <a className="mg-side-btn" href={moduleUrl(panelModuleFor(getUserRole()), '/', getUserRole())} title="Admin paneliga qaytiş">
              <ExternalLink size={18} />
              <span>Admin paneliga qaytiş</span>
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
              aria-label={collapsed ? 'Yon menyuni oçiş' : 'Yon menyuni yopiş'}
              aria-expanded={!collapsed}
              title={collapsed ? 'Yon menyuni oçiş' : 'Yon menyuni yopiş'}
              onClick={() => setCollapsed((value) => { localStorage.setItem(COLLAPSE_KEY, value ? '0' : '1'); return !value; })}
            >
              {collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
            </button>
            <div>
              <span className="mg-topbar-label">Sotuv bölimi</span>
              <h1>{current?.label ?? 'Leadlar'}</h1>
            </div>
          </div>
          <div className="mg-topbar-right">
            <HeaderMonthStats />
            <span className="mg-date"><CalendarRange size={16} />{todayLabel()}</span>
            <KpiPill />
            <NotificationBell tasksHref={`${base}/tasks`} />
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
