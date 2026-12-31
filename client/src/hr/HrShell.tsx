import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BookOpen, ChartColumn, GraduationCap, Home, CalendarCheck, CalendarOff, CalendarRange, ExternalLink, PanelLeftClose, PanelLeftOpen, Settings2, UsersRound, Wallet, MessageSquarePlus, Landmark, ShieldAlert, ClipboardCheck } from 'lucide-react';
import UserBlock from '../components/UserBlock';
import SectionTabs from '../components/SectionTabs';
import { activeTabs, inGroup, mergeNav, onPath } from '../components/navTabs';
import { getAdminUser, getUserRole, logoutAdmin } from '../services/auth';
import { isModuleSubdomain, moduleUrl, panelModuleFor } from '../services/subdomains';
import '../admin/manager-shell.css';
import '../admin/manager-glass.css';
import HeaderMonthStats from '../components/HeaderMonthStats';
import NotificationBell from '../components/NotificationBell';

const ROLE_LABEL = { hr: 'HR', superadmin: 'Yoshulli' } as const;
const COLLAPSE_KEY = 'mg-collapsed';
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const todayLabel = () => {
  const now = new Date();
  return `${now.getDate()} ${MONTHS[now.getMonth()]}, ${now.getFullYear()}`;
};

/**
 * HR kabineti: menejer paneli bilan bir xil qobiq (mg- tizimi).
 * `hr.` subdomenida ildizdan, asosiy saytda `/hr` ostida ishlaydi.
 */
export default function HrShell() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1');
  const user = getAdminUser();
  const base = isModuleSubdomain('hr') ? '' : '/hr';
  const allItems = [
    { label: 'Bosh sahifa', path: `${base}/dashboard`, icon: Home },
    { label: 'Xodimlar', path: `${base}/employees`, icon: UsersRound },
    { label: 'Xodimlar davomati', path: `${base}/attendance`, icon: CalendarCheck },
    { label: 'Ta‘tillar', path: `${base}/leaves`, icon: CalendarOff },
    { label: 'Oylik', path: `${base}/payroll`, icon: Wallet },
    { label: 'Oylik fan imtihonlari', hint: 'Öqituvçilar uçun', path: `${base}/exams`, icon: GraduationCap },
    { label: 'Yo‘riqnoma', hint: 'Xodimlar uçun: darslar va imtihon', path: `${base}/guides`, icon: BookOpen },
    { label: 'Natijalar', path: `${base}/results`, icon: ChartColumn },
    { label: 'Sozlamalar', path: `${base}/settings`, icon: Settings2 },
    { label: 'Vazifalar', path: `${base}/tasks`, icon: ClipboardCheck },
    { label: 'Murojaatlar', path: `${base}/tickets`, icon: MessageSquarePlus },
    { label: 'Avans / Qarz', path: `${base}/credit`, icon: Landmark },
    ...(user?.role === 'examiner' || user?.role === 'superadmin' ? [{ label: 'KPI tekşiruvi', path: `${base}/kpi-review`, icon: ShieldAlert }] : []),
  ];
  // Bir ma'noli sahifalar bitta bandda: ichida yorliqlar.
  const items = mergeNav(allItems, [
    { label: 'Davomat va ta‘til', paths: [`${base}/attendance`, `${base}/leaves`], tabLabels: { [`${base}/attendance`]: 'Davomat' } },
    { label: 'Imtihonlar va natijalar', paths: [`${base}/exams`, `${base}/results`], tabLabels: { [`${base}/exams`]: 'Imtihonlar' } },
  ]);
  const tabsNow = activeTabs(items, pathname);
  const current = tabsNow?.find((tab) => onPath(pathname, tab.path)) ?? items.find((item) => pathname.startsWith(item.path));
  const roleLabel = user && user.role in ROLE_LABEL ? ROLE_LABEL[user.role as keyof typeof ROLE_LABEL] : 'Xodim';

  return (
    <div className={`mg-app mg-t-glass${collapsed ? ' is-collapsed' : ''}`}>
      <aside className="mg-sidebar">
        <a href={`${base}/employees`} className="mg-brand" title="Today Ta’lim — HR">
          <span className="mg-brand-mark"><UsersRound size={22} /></span>
          <span>
            <b>Today Ta’lim</b>
            <small>HR</small>
          </span>
        </a>

        <nav className="mg-nav" aria-label="HR menyusi">
          <div className="mg-nav-group">
            <div className="mg-nav-title">KADRLAR</div>
            {items.map(({ label, hint, path, icon: Icon, tabs }) => (
              <NavLink key={path} to={path} title={hint ? `${label}: ${hint}` : label} className={({ isActive }) => `mg-nav-link${hint ? ' has-hint' : ''}${isActive || inGroup({ tabs }, pathname) ? ' is-active' : ''}`}>
                <Icon size={20} />
                <span className="mg-nav-text">{label}{hint && <small>{hint}</small>}</span>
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
              <span className="mg-topbar-label">HR</span>
              <h1>{current?.label ?? 'HR'}</h1>
            </div>
          </div>
          <div className="mg-topbar-right">
            <HeaderMonthStats />
            <span className="mg-date"><CalendarRange size={16} />{todayLabel()}</span>
            <NotificationBell tasksHref={`${base}/tasks`} />
            <span className="mg-role"><i />{roleLabel}</span>
          </div>
        </header>

        <section className="mg-content">
          <SectionTabs tabs={tabsNow} />
          <Outlet />
        </section>
      </main>
    </div>
  );
}
