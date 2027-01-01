import { useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Smartphone, Handshake, Trophy, LogIn, Scale, MonitorPlay, Landmark, PhoneCall, LayoutDashboard, Gauge, BookOpen, ClipboardList, CalendarDays, Users, GraduationCap, ExternalLink, Banknote, Gavel, BookOpenCheck, CircleCheckBig, FileCheck2, Tablet, ShieldCheck, BookMarked, Printer, Gift, CircleHelp, Receipt, Coins, HandCoins, UserCheck, Settings, ListChecks, ClipboardCheck, Globe, CalendarRange, UsersRound, DoorOpen, CalendarCheck, RefreshCcw, PanelLeftClose, PanelLeftOpen, type LucideIcon, MessageSquarePlus, ShieldAlert } from "lucide-react";

import { getAdminUser, logoutAdmin, type AppRole } from '../services/auth';
import UserBlock from '../components/UserBlock';
import NotificationBell from '../components/NotificationBell';
import HeaderMonthStats from '../components/HeaderMonthStats';
import { isPanelHost, moduleUrl, panelPath } from '../services/subdomains';
import { isGlobalPage } from '../lib/globalPages';
import NavGroup from '../components/NavGroup';
import SectionTabs from '../components/SectionTabs';
import { activeTabs, inGroup, mergeNav, onPath, type NavMerge } from '../components/navTabs';
import { PanelSwitchDialog } from './PanelSwitchDialog';
import { useUntestedCount } from '../lib/useUntestedCount';
import './manager-shell.css';
import './manager-glass.css';

const ROLE_LABELS: Record<AppRole, string> = {
  superadmin: "Yoshulli",
  manager: "Menejer",
  examiner: "Imtihonçi",
  teacher: "Öqituvçi",
  publisher: "Naşriyot",
  author: "Savol tuzuvçi",
  yurist: "Yurist",
  accountant: "Moliyaçi",
  hr: "HR",
  head_manager: "Bosh menejer",
  chief_accountant: "Bosh moliyaçi",
  head_teacher: "Bosh öqituvçi",
  sales: "Sotuv", project_manager: 'Loyihalar menejeri',
  support_teacher: "Support öqituvçi",
  warehouse: "Ombor mudiri",
  branch: "Filial",
  tablet: "Imtihon planşeti",
};

interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  roles: AppRole[];
  section: string;
  end?: boolean;
}

const OWNER: AppRole[] = ["superadmin"];

/** Bir ma'noli sahifalar menyuda bitta band, ichida yorliqlar. */
const NAV_MERGE: NavMerge[] = [
  { label: "Oylik beriş", paths: ["/admin/payouts", "/admin/partner-rewards"] },
  { label: "KPI", paths: ["/admin/kpi", "/admin/kpi-review"], tabLabels: { "/admin/kpi": "KPI qoidalari" } },
  { label: "Öqituvçilar", paths: ["/admin/teachers", "/admin/teacher-rating"], tabLabels: { "/admin/teacher-rating": "Reyting" } },
  { label: "Sayt", paths: ["/admin/site", "/admin/courses"] },
  { label: "Sozlamalar", paths: ["/admin/settings", "/admin/lists"] },
  { label: "Guruhlar", paths: ["/admin/groups", "/admin/ended-groups"], tabLabels: { "/admin/groups": "Faol guruhlar" } },
  { label: "Darslar", paths: ["/admin/attendance", "/admin/lesson-control", "/admin/makeups"] },
  { label: "Mavzular", paths: ["/admin/course-plans", "/admin/topic-tests"] },
];
const EXAMINER: AppRole[] = ["examiner"];
const HEAD_TEACHER: AppRole[] = ["head_teacher"];

/**
 * Superadmin markaz egasi: pul, odamlar, KPI, o'quv nazorati, sayt va sozlamalar.
 * Kundalik ishlar (qabul, guruh, davomat, imtihon, kitob buyurtmalari) o'z panellarida.
 */
const navigation: NavItem[] = [
  { section: "ASOSIY", label: "Boşqaruv paneli", path: "/admin", icon: LayoutDashboard, roles: OWNER, end: true },
  { section: "ASOSIY", label: "Sotuv bölimi", path: "/admin/sales-overview", icon: PhoneCall, roles: OWNER },
  { section: "ASOSIY", label: "Xarajatlar", path: "/admin/expenses", icon: Receipt, roles: OWNER },
  { section: "ASOSIY", label: "Kassa nazorati", path: "/admin/cash", icon: Coins, roles: OWNER },
  { section: "ASOSIY", label: "Oylik beriş", path: "/admin/payouts", icon: HandCoins, roles: OWNER },
  { section: "ASOSIY", label: "Hamkor mukofotlari", path: "/admin/partner-rewards", icon: Handshake, roles: OWNER },
  { section: "ASOSIY", label: "Davlat loyihalari (2+6)", path: "/admin/projects", icon: Scale, roles: OWNER },
  { section: "ASOSIY", label: "Vazifalar", path: "/admin/tasks", icon: ClipboardCheck, roles: ["superadmin", "examiner", "publisher", "head_teacher"] },
  { section: "ÖQUV NAZORATI", label: "Guruhlar", path: "/admin/groups", icon: UsersRound, roles: HEAD_TEACHER },
  { section: "ÖQUV NAZORATI", label: "Davomat", path: "/admin/attendance", icon: CalendarCheck, roles: HEAD_TEACHER },
  { section: "ÖQUV NAZORATI", label: "Darslar nazorati", path: "/admin/lesson-control", icon: MonitorPlay, roles: HEAD_TEACHER },
  { section: "ÖQUV NAZORATI", label: "Qoldirilgan darslar", path: "/admin/makeups", icon: RefreshCcw, roles: HEAD_TEACHER },
  { section: "ÖQUV NAZORATI", label: "Kurs rejasi", path: "/admin/course-plans", icon: BookOpenCheck, roles: HEAD_TEACHER },
  { section: "ÖQUV NAZORATI", label: "Natijalar (tekşiruv)", path: "/admin/results", icon: FileCheck2, roles: HEAD_TEACHER },
  { section: "ÖQUV NAZORATI", label: "Tugatilgan guruhlar", path: "/admin/ended-groups", icon: GraduationCap, roles: HEAD_TEACHER },
  { section: "ÖQUV NAZORATI", label: "Tadbirlar", path: "/admin/events", icon: CalendarDays, roles: HEAD_TEACHER },
  { section: "ÖQUV NAZORATI", label: "KPI tekşiruvi", path: "/admin/kpi-review", icon: ShieldAlert, roles: HEAD_TEACHER },
  { section: "ÖQUV NAZORATI", label: "Sinflar", path: "/admin/rooms", icon: DoorOpen, roles: HEAD_TEACHER },
  { section: "XODIMLAR VA MAOŞ", label: "Xodimlar", path: "/admin/users", icon: ShieldCheck, roles: OWNER },
  { section: "XODIMLAR VA MAOŞ", label: "Oyliklar", path: "/admin/salaries", icon: Banknote, roles: OWNER },
  { section: "XODIMLAR VA MAOŞ", label: "Jarimalar", path: "/admin/fines", icon: Gavel, roles: OWNER },
  { section: "XODIMLAR VA MAOŞ", label: "KPI", path: "/admin/kpi", icon: Gauge, roles: OWNER },
  { section: "XODIMLAR VA MAOŞ", label: "KPI tekşiruvi", path: "/admin/kpi-review", icon: ShieldAlert, roles: OWNER },
  { section: "XODIMLAR VA MAOŞ", label: "Murojaatlar", path: "/admin/tickets", icon: MessageSquarePlus, roles: OWNER },
  { section: "XODIMLAR VA MAOŞ", label: "Avans / Qarz so‘rovlari", path: "/admin/credits", icon: Landmark, roles: OWNER },
  { section: "ÖQITUVÇI VA ÖQUVÇILAR", label: "Saqlab qolish", path: "/admin/retention", icon: UserCheck, roles: OWNER },
  { section: "ÖQITUVÇI VA ÖQUVÇILAR", label: "Öqituvçilar reytingi", path: "/admin/teacher-rating", icon: Trophy, roles: OWNER },
  { section: "ÖQITUVÇI VA ÖQUVÇILAR", label: "Öqituvçilar", path: "/admin/teachers", icon: Users, roles: OWNER },
  { section: "ÖQITUVÇI VA ÖQUVÇILAR", label: "Öquvçilar", path: "/admin/roster", icon: GraduationCap, roles: OWNER },
  { section: "ÖQITUVÇI VA ÖQUVÇILAR", label: "Telefonlar", path: "/admin/phones", icon: Smartphone, roles: OWNER },
  { section: "ÖQUV", label: "Guruhlar", path: "/admin/group-hub", icon: BookOpenCheck, roles: OWNER },
  { section: "ÖQUV", label: "Tadbirlar", path: "/admin/events", icon: CalendarDays, roles: OWNER },
  { section: "ÖQUV", label: "Dökon", path: "/admin/shop", icon: Gift, roles: OWNER },
  { section: "ÖQUV", label: "Kitoblar", path: "/admin/books", icon: BookMarked, roles: OWNER },
  { section: "IMTIHON", label: "Bugungi imtihonlar", path: "/admin/exam", icon: FileCheck2, roles: EXAMINER, end: true },
  { section: "IMTIHON", label: "Imtihon tayinlaş", path: "/admin/exam/events", icon: ClipboardList, roles: EXAMINER },
  { section: "IMTIHON", label: "Mavzular", path: "/admin/course-plans", icon: BookOpenCheck, roles: EXAMINER },
  { section: "IMTIHON", label: "Mavzu testlari", path: "/admin/topic-tests", icon: ListChecks, roles: EXAMINER },
  { section: "IMTIHON", label: "Planşetlar", path: "/admin/exam/tablets", icon: Tablet, roles: EXAMINER },
  { section: "IMTIHON", label: "Natijalar", path: "/admin/exam/results", icon: CircleCheckBig, roles: EXAMINER },
  { section: "SAYT", label: "Kurslar", path: "/admin/courses", icon: BookOpen, roles: OWNER },
  { section: "SAYT", label: "Sayt ma‘lumotlari", path: "/admin/site", icon: Globe, roles: OWNER },
  { section: "TIZIM", label: "Röyxatlar", path: "/admin/lists", icon: ListChecks, roles: OWNER },
  { section: "TIZIM", label: "Sozlamalar", path: "/admin/settings", icon: Settings, roles: OWNER },
  // Bosh öqituvçi va imtihonçi uçun umumiy işlar menyu oxirida.
  { section: "BOŞQA", label: "Murojaatlar", path: "/admin/tickets", icon: MessageSquarePlus, roles: HEAD_TEACHER },
  { section: "BOŞQA", label: "Avans / Qarz", path: "/admin/credit", icon: Landmark, roles: ["head_teacher", "examiner"] },
];

const COLLAPSE_KEY = "mg-collapsed";
const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
function todayLabel() {
  const now = new Date();
  return `${now.getDate()} ${MONTHS[now.getMonth()]}, ${now.getFullYear()}`;
}

/** Superadmin, examiner, savol tuzuvchi va boshqa rollar uchun umumiy qobiq (menejer paneli bilan bir xil mg- tizimi). */
export default function AdminLayout() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === "1");
  const [switching, setSwitching] = useState(false);
  const user = getAdminUser();
  const role = user?.role ?? "superadmin";
  const isAdminSubdomain = isPanelHost();
  const isPanelSubdomain = isAdminSubdomain || window.location.hostname.toLowerCase().startsWith('qabul.');
  const publicSiteUrl = isPanelSubdomain
    ? `${window.location.protocol}//${window.location.hostname.replace(/^(superadmin|manager|qabul)\./, '')}${window.location.port ? `:${window.location.port}` : ''}`
    : '/';
  const items = mergeNav(navigation.filter((item) => item.roles.includes(role)), NAV_MERGE, panelPath);
  const tabsNow = activeTabs(items, pathname);
  const untested = useUntestedCount(role === "superadmin");
  const sections = Array.from(new Set(items.map((item) => item.section)));
  const plain = pathname.replace(/\/$/, '');
  const isHere = (path: string, end?: boolean) => { const full = panelPath(path).replace(/\/$/, ''); return end ? plain === full : plain === full || plain.startsWith(`${full}/`); };
  const tabNow = tabsNow?.filter((tab) => onPath(plain || '/', tab.path)).sort((a, b) => b.path.length - a.path.length)[0];
  const current = tabNow ?? [...items].reverse().find((item) => {
    const target = panelPath(item.path).replace(/\/$/, '');
    return item.end ? plain === target : plain === target || plain.startsWith(`${target}/`);
  });

  return (
    <div className={`mg-app mg-t-glass${collapsed ? " is-collapsed" : ""}`}>
      <aside className="mg-sidebar">
        <a href={panelPath(items[0]?.path ?? '/admin')} className="mg-brand" title="Today Ta’lim">
          <span className="mg-brand-mark"><GraduationCap size={22} /></span>
          <span>
            <b>Today Ta’lim</b>
            <small>{ROLE_LABELS[role].toUpperCase()}</small>
          </span>
        </a>

        <nav className="mg-nav" aria-label="Asosiy menyu">
          {sections.map((section) => (
            <NavGroup key={section} id={`admin-${section}`} title={section} defaultOpen hasActive={items.some((item) => item.section === section && (isHere(item.path, item.end) || inGroup(item, pathname)))}>
              {items.filter((item) => item.section === section).map(({ label, path, icon: Icon, end, tabs }) => (
                <NavLink key={path} to={panelPath(path)} end={end} title={label} className={({ isActive }) => `mg-nav-link${isActive || inGroup({ tabs }, pathname) ? " is-active" : ""}`}>
                  <Icon size={20} />
                  <span>{label}</span>
                  {path === "/admin/untested" && untested > 0 && <b className="mg-nav-badge" aria-label={`${untested} ta imtihonsiz`}>{untested}</b>}
                </NavLink>
              ))}
            </NavGroup>
          ))}
        </nav>

        <div className="mg-side-foot">
          <UserBlock name={user?.fullName ?? ROLE_LABELS[role]} roleLabel={ROLE_LABELS[role]} onLogout={() => { logoutAdmin(true); navigate('/login', { replace: true }); }} />
          <div className="mg-side-row">
          {role === 'superadmin' && (
            <a className="mg-side-btn" href={moduleUrl('author', '/')} title="Savol tuzuvçi paneli">
              <CircleHelp size={18} />
              <span>Savol tuzuvçi paneli</span>
            </a>
          )}
          {role === 'superadmin' && (
            <a className="mg-side-btn" href={moduleUrl('sotuv', '/')} title="Sotuv paneli (leadlar)">
              <PhoneCall size={18} />
              <span>Sotuv paneli</span>
            </a>
          )}
          {(role === 'examiner' || role === 'superadmin') && (
            <a className="mg-side-btn" href={moduleUrl('hr', role === 'examiner' ? '/tests' : '/')} title={role === 'examiner' ? 'Xodim imtihonlari' : 'HR paneli'}>
              <UsersRound size={18} />
              <span>{role === 'examiner' ? 'Xodim imtihonlari' : 'HR paneli'}</span>
            </a>
          )}
          {(role === 'publisher' || role === 'superadmin') && (
            <a className="mg-side-btn" href={moduleUrl('publisher', '/')} title="Naşriyot portali">
              <Printer size={18} />
              <span>Naşriyot portali</span>
            </a>
          )}
          {role !== 'superadmin' && (
            <a className="mg-side-btn" href={publicSiteUrl} title="Asosiy saytga qaytiş">
            <ExternalLink size={18} />
            <span>Asosiy saytga qaytiş</span>
          </a>
          )}
          </div>
        </div>
      </aside>

      <main className="mg-main">
        <header className="mg-topbar">
          <div className="mg-topbar-left">
            <button
              type="button"
              className="mg-collapse"
              aria-label={collapsed ? "Yon menyuni oçiş" : "Yon menyuni yopiş"}
              aria-expanded={!collapsed}
              title={collapsed ? "Yon menyuni oçiş" : "Yon menyuni yopiş"}
              onClick={() => setCollapsed((value) => { localStorage.setItem(COLLAPSE_KEY, value ? "0" : "1"); return !value; })}
            >
              {collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
            </button>
            <div>
              <span className="mg-topbar-label">Today Ta’lim markazi</span>
              <h1>{current?.label ?? "Ma’muriy boşqaruv"}</h1>
            </div>
          </div>
          <div className="mg-topbar-right">
            {role === "superadmin" && isGlobalPage(pathname) && (
              <span className="mg-global-pill" title="Bu bo‘lim filialga bog‘liq emas: o‘zgarishlar butun tizimga ta’sir qiladi"><Globe size={15} />Umumiy · hamma filial</span>
            )}
            <HeaderMonthStats />
            <span className="mg-date"><CalendarRange size={16} />{todayLabel()}</span>
            {role === "superadmin" && (
              <button type="button" className="mg-date" style={{ cursor: "pointer" }} onClick={() => setSwitching(true)} title="Istalgan xodim paneliga parolsiz kiriş">
                <LogIn size={16} />Panelga kiriş
              </button>
            )}
            <NotificationBell tasksHref={panelPath('/admin/tasks')} />
            <span className="mg-role"><i />{ROLE_LABELS[role]}</span>
          </div>
        </header>
        {switching && <PanelSwitchDialog onClose={() => setSwitching(false)} />}

        <section className="mg-content">
          <SectionTabs tabs={tabsNow} />
          <Outlet />
        </section>
      </main>
    </div>
  );
}
