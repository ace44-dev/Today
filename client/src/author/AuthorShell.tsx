import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BookOpenCheck, CalendarRange, ClipboardList, CircleHelp, ChevronDown, ExternalLink, FilePenLine, LayoutDashboard, ListPlus, PanelLeftClose, PanelLeftOpen, MessageSquarePlus, Landmark, ClipboardCheck } from 'lucide-react';
import NotificationBell from '../components/NotificationBell';
import HeaderMonthStats from '../components/HeaderMonthStats';
import KpiPill from '../results/KpiPill';
import { getAdminUser, getUserRole, logoutAdmin } from '../services/auth';
import UserBlock from '../components/UserBlock';
import { isModuleSubdomain, moduleUrl, panelModuleFor } from '../services/subdomains';
import '../admin/manager-shell.css';
import '../admin/manager-glass.css';
import './author.css';
import { usePaperPages } from './paperPages';

const ROLE_LABEL = { author: 'Savol tuzuvçi', superadmin: 'Yoshulli' } as const;
const COLLAPSE_KEY = 'mg-collapsed';
const EXAMS_OPEN_KEY = 'author-exams-open';
const BANK_OPEN_KEY = 'author-bank-open';
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const todayLabel = () => {
  const now = new Date();
  return `${now.getDate()} ${MONTHS[now.getMonth()]}, ${now.getFullYear()}`;
};

/**
 * Savol tuzuvchi kabineti: menejer paneli bilan bir xil qobiq (mg- tizimi: shisha yon panel, topbar).
 * `author.` subdomenida ildizdan, asosiy saytda `/author` ostida ishlaydi.
 */
export default function AuthorShell() {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  // Faol band yon menyu ichida ko'rinib turishi uchun
  useEffect(() => {
    document.querySelector('.mg-nav-link.is-active')?.scrollIntoView({ block: 'nearest' });
  }, [pathname]);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1');
  const user = getAdminUser();
  const onSubdomain = isModuleSubdomain('author');
  const base = onSubdomain ? '' : '/author';
  const roleLabel = user && user.role in ROLE_LABEL ? ROLE_LABEL[user.role as keyof typeof ROLE_LABEL] : 'Xodim';
  const [bankOpen, setBankOpen] = useState(() => localStorage.getItem(BANK_OPEN_KEY) === '1');
  const [examsOpen, setExamsOpen] = useState(() => localStorage.getItem(EXAMS_OPEN_KEY) !== '0');
  const bankItems = [
    { label: 'Umumiy köriniş', path: base || '/', icon: LayoutDashboard, end: true },
    { label: 'Qabul testi savollari', path: `${base}/placement`, icon: CircleHelp, end: false },
    { label: 'Psixologik sörovnoma', path: `${base}/psych`, icon: ClipboardList, end: false },
  ];
  const { pages } = usePaperPages();
  const examItems = [
    ...pages.map((page) => ({ label: page.label, path: `${base}/exams/${page.slug}`, icon: page.icon, end: false })),
    { label: 'Fanlar', path: `${base}/subjects`, icon: ListPlus, end: false },
  ];
  const planItem = { label: 'Kurs rejasi', path: `${base}/course-plans`, icon: BookOpenCheck, end: false };
  const tasksItem = { label: 'Vazifalar', path: `${base}/tasks`, icon: ClipboardCheck, end: false };
  const ticketsItem = { label: 'Murojaatlar', path: `${base}/tickets`, icon: MessageSquarePlus, end: false };
  const creditItem = { label: 'Avans / Qarz', path: `${base}/credit`, icon: Landmark, end: false };
  const items = [...bankItems, ...examItems, planItem, tasksItem, ticketsItem, creditItem];
  const inExams = examItems.some((item) => pathname.startsWith(item.path));
  const examsShown = examsOpen || inExams;
  const bankShown = bankOpen || !inExams;
  const current = items.find((item) => (item.end ? pathname.replace(/\/$/, '') === item.path.replace(/\/$/, '') : pathname.startsWith(item.path)));

  return (
    <div className={`mg-app mg-t-glass mg-t-author${collapsed ? ' is-collapsed' : ''}`}>
      <aside className="mg-sidebar">
        <a href={base || '/'} className="mg-brand" title="Today Ta’lim — Savol tuzuvçi">
          <span className="mg-brand-mark"><FilePenLine size={22} /></span>
          <span>
            <b>Today Ta’lim</b>
            <small>SAVOL TUZUVÇI</small>
          </span>
        </a>

        <nav className="mg-nav" aria-label="Savol tuzuvçi menyusi">
          <div className={`mg-nav-group${bankShown ? '' : ' is-closed'}`}>
            <button
              type="button"
              className="mg-nav-title mg-nav-toggle"
              aria-expanded={bankShown}
              onClick={() => setBankOpen((value) => { localStorage.setItem(BANK_OPEN_KEY, value ? '0' : '1'); return !value; })}
            >
              <span>SAVOLLAR BANKI</span>
              <ChevronDown size={14} aria-hidden="true" />
            </button>
            {bankItems.map(({ label, path, icon: Icon, end }) => (
              <NavLink key={path} to={path} end={end} title={label} className={({ isActive }) => `mg-nav-link${isActive ? ' is-active' : ''}`}>
                <Icon size={20} />
                <span>{label}</span>
              </NavLink>
            ))}
          </div>
          <div className={`mg-nav-group${examsShown ? '' : ' is-closed'}`}>
            <button
              type="button"
              className="mg-nav-title mg-nav-toggle"
              aria-expanded={examsShown}
              onClick={() => setExamsOpen((value) => { localStorage.setItem(EXAMS_OPEN_KEY, value ? '0' : '1'); return !value; })}
            >
              <span>IMTIHON VARAQLARI</span>
              <ChevronDown size={14} aria-hidden="true" />
            </button>
            {examItems.map(({ label, path, icon: Icon, end }) => (
              <NavLink key={path} to={path} end={end} title={label} className={({ isActive }) => `mg-nav-link${isActive ? ' is-active' : ''}`}>
                <Icon size={20} />
                <span>{label}</span>
              </NavLink>
            ))}
          </div>
          <div className="mg-nav-group">
            <div className="mg-nav-title">DARS REJALARI</div>
            <NavLink to={planItem.path} title={planItem.label} className={({ isActive }) => `mg-nav-link${isActive ? ' is-active' : ''}`}>
              <planItem.icon size={20} />
              <span>{planItem.label}</span>
            </NavLink>
          </div>
          <div className="mg-nav-group">
            <div className="mg-nav-title">ISH</div>
            {[tasksItem, ticketsItem, creditItem].map(({ label, path, icon: Icon }) => (
              <NavLink key={path} to={path} title={label} className={({ isActive }) => `mg-nav-link${isActive ? ' is-active' : ''}`}>
                <Icon size={20} />
                <span>{label}</span>
              </NavLink>
            ))}
          </div>
        </nav>

        <div className="mg-side-foot">
          <UserBlock name={user?.fullName ?? roleLabel} roleLabel={roleLabel} onLogout={() => { logoutAdmin(true); navigate('/login', { replace: true }); }} />
          {user?.role !== 'author' && (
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
              <span className="mg-topbar-label">Savol tuzuvçi</span>
              <h1>{current?.label ?? 'Savol tuzuvçi'}</h1>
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
