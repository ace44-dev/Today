import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Scale, Banknote, CalendarRange, ExternalLink, Handshake, LayoutDashboard, ListChecks, PanelLeftClose, PanelLeftOpen, Wallet, MessageSquarePlus, Landmark, Gauge, ClipboardCheck } from 'lucide-react';
import NotificationBell from '../components/NotificationBell';
import HeaderMonthStats from '../components/HeaderMonthStats';
import KpiPill from '../results/KpiPill';
import PlanPill from './PlanPill';
import OwnerScopeSwitch from './OwnerScopeSwitch';
import { freshSessionUrl, getAdminUser, getUserRole, logoutAdmin } from '../services/auth';
import UserBlock from '../components/UserBlock';
import SectionTabs from '../components/SectionTabs';
import { activeTabs, inGroup, onPath, type NavTab } from '../components/navTabs';
import { isModuleSubdomain, moduleUrl, panelModuleFor, roleHostRedirect } from '../services/subdomains';
import '../admin/manager-shell.css';
import '../admin/manager-glass.css';

const ROLE_LABEL = { accountant: 'Moliyaçi', chief_accountant: 'Bosh moliyaçi', superadmin: 'Yoshulli' } as const;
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
  // Bosh moliyachi o'z manzilida (boshmoliya.) ishlaydi.
  useEffect(() => { const url = roleHostRedirect('accountant', getUserRole()); if (url) window.location.replace(freshSessionUrl(url)); }, []);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1');
  const user = getAdminUser();
  const base = isModuleSubdomain('accountant') ? '' : '/accountant';
  const chief = user?.role === 'chief_accountant';
  // Bir ma'noli sahifalar bitta bandda: ichida yorliqlar (pul qabul qilish, oylik, KPI, avans).
  const items: { label: string; path: string; icon: typeof Wallet; end: boolean; tabs?: NavTab[] }[] = [
    { label: 'Bugun', path: base || '/', icon: LayoutDashboard, end: true },
    { label: 'Narx suhbati', path: `${base}/deals`, icon: Handshake, end: false },
    { label: 'Moliya', path: `${base}/finance`, icon: Wallet, end: false, tabs: [
      { label: 'Tölovlar', path: `${base}/finance` }, { label: 'Kassa', path: `${base}/cash` }, { label: 'Kitob puli', path: `${base}/book-money` },
    ] },
    { label: 'Oylik beriş', path: `${base}/payouts`, icon: Banknote, end: false, tabs: [
      { label: 'Oylik beriş', path: `${base}/payouts` },
      ...(chief ? [{ label: 'Mukofot va jarima', path: `${base}/payroll` }] : []),
      { label: 'Hamkor mukofotlari', path: `${base}/partner-rewards` },
    ] },
    { label: 'Davlat loyihalari (2+6)', path: `${base}/projects`, icon: Scale, end: false },
    ...(chief || user?.role === 'superadmin' ? [{ label: 'KPI', path: chief ? `${base}/kpi` : `${base}/kpi-review`, icon: Gauge, end: false, tabs: [
      ...(chief ? [{ label: 'Moliyaçilar KPI’si', path: `${base}/kpi` }] : []), { label: 'KPI tekşiruvi', path: `${base}/kpi-review` },
    ] }] : []),
    { label: 'Avans / Qarz', path: `${base}/credit`, icon: Landmark, end: false, tabs: [
      { label: 'Mening avans / qarzim', path: `${base}/credit` }, ...(chief ? [{ label: 'Xodimlar sörovlari', path: `${base}/credits` }] : []),
    ] },
    { label: 'Röyxatlar', path: `${base}/lists`, icon: ListChecks, end: false },
    { label: 'Vazifalar', path: `${base}/tasks`, icon: ClipboardCheck, end: false },
    { label: 'Murojaatlar', path: `${base}/tickets`, icon: MessageSquarePlus, end: false },
  ];
  const tabsNow = activeTabs(items, pathname);
  const tabNow = tabsNow?.filter((tab) => onPath(pathname, tab.path)).sort((a, b) => b.path.length - a.path.length)[0];
  const current = tabNow ?? items.find((item) => (item.end ? pathname.replace(/\/$/, '') === item.path.replace(/\/$/, '') : pathname.startsWith(item.path)));
  const panelName = user?.role === 'chief_accountant' ? 'Bosh moliyaçi paneli' : 'Moliyaçi paneli';
  const roleLabel = user && user.role in ROLE_LABEL ? ROLE_LABEL[user.role as keyof typeof ROLE_LABEL] : 'Xodim';

  return (
    <div className={`mg-app mg-t-glass${collapsed ? ' is-collapsed' : ''}`}>
      <aside className="mg-sidebar">
        <a href={base || '/'} className="mg-brand" title={`Today Ta’lim — ${panelName}`}>
          <span className="mg-brand-mark"><Wallet size={22} /></span>
          <span>
            <b>Today Ta’lim</b>
            <small>{panelName.toUpperCase()}</small>
          </span>
        </a>

        <nav className="mg-nav" aria-label="Moliyaçi menyusi">
          <div className="mg-nav-group">
            <div className="mg-nav-title">IŞ STOLI</div>
            {items.map(({ label, path, icon: Icon, end, tabs }) => (
              <NavLink key={path} to={path} end={end} title={label} className={({ isActive }) => `mg-nav-link${isActive || inGroup({ tabs }, pathname) ? ' is-active' : ''}`}>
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
              <span className="mg-topbar-label">{panelName}</span>
              <h1>{current?.label ?? 'Moliya'}</h1>
            </div>
          </div>
          <PlanPill />
          <div className="mg-topbar-right">
            <OwnerScopeSwitch />
            {/* Moliyachida undovni o'rtadagi reja paneli beradi, bu yerda faqat raqamlar. */}
            <HeaderMonthStats compact={getUserRole() === 'accountant' || getUserRole() === 'chief_accountant'} />
            <span className="mg-date"><CalendarRange size={16} />{todayLabel()}</span>
            <KpiPill />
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
