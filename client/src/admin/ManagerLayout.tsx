import { useEffect, useState } from "react";
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Smartphone, Sun, Scale, MonitorPlay, BookOpenCheck, CalendarCheck, CalendarDays, CalendarRange, ClipboardCheck, DoorOpen, Gift, FileCheck2, GraduationCap, AlarmClockOff, ArrowRightLeft, Users, Handshake, Menu, UserCheck, CalendarClock, PanelLeftClose, PanelLeftOpen, UserPlus, UsersRound, Wallet, type LucideIcon, MessageSquarePlus, Landmark, ShieldAlert } from "lucide-react";

import { getAdminUser, logoutAdmin } from '../services/auth';
import UserBlock from '../components/UserBlock';
import NotificationBell from '../components/NotificationBell';
import HeaderMonthStats from '../components/HeaderMonthStats';
import KpiPill from '../results/KpiPill';
import './manager-shell.css';
import './manager-glass.css';
import { panelPath, roleHostRedirect } from '../services/subdomains';
import { freshSessionUrl } from '../services/auth';
import NavGroup from '../components/NavGroup';
import SectionTabs from '../components/SectionTabs';
import { activeTabs, inGroup, mergeNav, type NavMerge } from '../components/navTabs';
import { useUntestedCount } from '../lib/useUntestedCount';

interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  section: string;
  /** Kimga: servis menejeri (filialdagi kundalik ish), bosh menejer (guruhlar va nazorat) yoki ikkalasiga. */
  for: "service" | "head" | "both";
}

/**
 * Menejer paneli ikki rolga alohida (26.12 uchrashuvi):
 * - servis menejeri: o'quvchini qabul qiladi, guruhga qo'yadi, davomat oladi, ko'chirish yuboradi, o'z o'quvchilarini saqlab qoladi;
 * - bosh menejer: guruh ochadi, o'qituvchi va menejer biriktiradi, o'qituvchilar bilan ishlaydi, markaz bo'yicha saqlab qolish,
 *   sinfxona, tadbirlar va do'kon.
 */
/** Bir ma'noli sahifalar menyuda bitta band, ichida yorliqlar. */
const NAV_MERGE: NavMerge[] = [
  { label: "Qabul", paths: ["/admin/students", "/admin/untested"], tabLabels: { "/admin/students": "Qabul" } },
  { label: "Davomat", paths: ["/admin/attendance", "/admin/lesson-control", "/admin/phones"], tabLabels: { "/admin/attendance": "Öquvçilar davomati" } },
  { label: "Xodimlar davomati", paths: ["/admin/staff-attendance", "/admin/staff-leaves"], tabLabels: { "/admin/staff-attendance": "Davomat", "/admin/staff-leaves": "Ruxsatlar" } },
  { label: "Guruhlar", paths: ["/admin/groups", "/admin/ended-groups"], tabLabels: { "/admin/groups": "Faol guruhlar" } },
];

const navigation: NavItem[] = [
  { section: "ASOSIY", label: "Bugun", path: "/admin/today", icon: Sun, for: "service" },
  { section: "ASOSIY", label: "Vazifalar", path: "/admin/tasks", icon: ClipboardCheck, for: "both" },
  { section: "ÖQUVÇI YÖLI", label: "Qabul", path: "/admin/students", icon: UserPlus, for: "service" },
  { section: "ÖQUVÇI YÖLI", label: "Imtihonsiz qolganlar", path: "/admin/untested", icon: AlarmClockOff, for: "service" },
  { section: "ÖQUVÇI YÖLI", label: "Öquvçilar", path: "/admin/roster", icon: Users, for: "service" },
  { section: "ÖQUVÇI YÖLI", label: "Guruhga qöyiş", path: "/admin/deals", icon: Handshake, for: "service" },
  { section: "ÖQUVÇI YÖLI", label: "Guruhlar", path: "/admin/groups", icon: UsersRound, for: "service" },
  { section: "ÖQUVÇI YÖLI", label: "Köçirişlar", path: "/admin/transfers", icon: ArrowRightLeft, for: "service" },
  { section: "ÖQUVÇI YÖLI", label: "Davlat loyihalari (2+6)", path: "/admin/projects", icon: Scale, for: "service" },
  { section: "DAVOMAT", label: "Öquvçilar davomati", path: "/admin/attendance", icon: CalendarCheck, for: "service" },
  { section: "DAVOMAT", label: "Darslar nazorati", path: "/admin/lesson-control", icon: MonitorPlay, for: "service" },
  { section: "DAVOMAT", label: "Telefonlar", path: "/admin/phones", icon: Smartphone, for: "service" },
  { section: "DAVOMAT", label: "Xodimlar davomati", path: "/admin/staff-attendance", icon: UserCheck, for: "service" },
  { section: "DAVOMAT", label: "Xodim ruxsatlari", path: "/admin/staff-leaves", icon: CalendarClock, for: "service" },
  { section: "NATIJA VA MOLIYA", label: "Öqituvçi natijalari", path: "/admin/results", icon: FileCheck2, for: "service" },
  { section: "NATIJA VA MOLIYA", label: "Moliya", path: "/admin/finance", icon: Wallet, for: "service" },
  { section: "NATIJA VA MOLIYA", label: "Saqlab qoliş", path: "/admin/retention", icon: UserCheck, for: "service" },
  { section: "NATIJA VA MOLIYA", label: "Tadbirlar", path: "/admin/events", icon: CalendarDays, for: "service" },

  { section: "GURUHLAR", label: "Guruhlar", path: "/admin/groups", icon: UsersRound, for: "head" },
  { section: "GURUHLAR", label: "Tugatilgan guruhlar", path: "/admin/ended-groups", icon: GraduationCap, for: "head" },
  { section: "NAZORAT", label: "Saqlab qoliş", path: "/admin/retention", icon: UserCheck, for: "head" },
  { section: "NAZORAT", label: "Darslar nazorati", path: "/admin/lesson-control", icon: MonitorPlay, for: "head" },
  { section: "NAZORAT", label: "Öqituvçi natijalari", path: "/admin/results", icon: FileCheck2, for: "head" },
  { section: "NAZORAT", label: "Xodim ruxsatlari", path: "/admin/staff-leaves", icon: CalendarClock, for: "head" },
  { section: "NAZORAT", label: "KPI tekşiruvi", path: "/admin/kpi-review", icon: ShieldAlert, for: "head" },
  { section: "MARKAZ", label: "Sinflar", path: "/admin/rooms", icon: DoorOpen, for: "head" },
  { section: "MARKAZ", label: "Tadbirlar", path: "/admin/events", icon: CalendarDays, for: "head" },
  { section: "MARKAZ", label: "Dökon", path: "/admin/shop", icon: Gift, for: "head" },

  { section: "BOŞQA", label: "Murojaatlar", path: "/admin/tickets", icon: MessageSquarePlus, for: "both" },
  { section: "BOŞQA", label: "Avans / Qarz", path: "/admin/credit", icon: Landmark, for: "both" },
  { section: "BOŞQA", label: "Kurs rejasi", path: "/admin/course-plans", icon: BookOpenCheck, for: "service" },
];

const COLLAPSE_KEY = "mg-collapsed";
const readCollapsed = () => localStorage.getItem(COLLAPSE_KEY) === "1";

const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
function todayLabel() {
  const now = new Date();
  return `${now.getDate()} ${MONTHS[now.getMonth()]}, ${now.getFullYear()}`;
}

export default function ManagerLayout() {
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [drawer, setDrawer] = useState(false);
  const user = getAdminUser();
  const branch = user?.branchName?.trim();
  const roleName = user?.role === "head_manager" ? "Bosh menejer" : "Menejer";
  const panelName = user?.role === "head_manager" ? "Bosh menejer paneli" : "Menejer paneli";
  const { pathname } = useLocation();
  const plain = pathname.replace(/\/$/, '');
  const isHere = (path: string) => { const full = panelPath(path).replace(/\/$/, ''); return plain === full || plain.startsWith(`${full}/`); };
  const isHead = user?.role === "head_manager";
  const roleNav = navigation.filter((item) => item.for === "both" || item.for === (isHead ? "head" : "service"));
  const visibleNav = mergeNav(roleNav, NAV_MERGE, panelPath);
  const tabsNow = activeTabs(visibleNav, pathname);
  // Boshqa rolning sahifasiga to'g'ridan-to'g'ri havola bilan kirilsa, o'z menyusining birinchi sahifasiga qaytadi.
  const foreign = navigation.some((item) => isHere(item.path)) && !roleNav.some((item) => isHere(item.path));
  const sections = Array.from(new Set(visibleNav.map((item) => item.section)));
  const untested = useUntestedCount(true);
  useEffect(() => { setDrawer(false); }, [pathname]);
  // Bosh menejer o'z manzilida (boshmenejer.) ishlaydi.
  useEffect(() => { const url = roleHostRedirect('manager', user?.role); if (url) window.location.replace(freshSessionUrl(url)); }, [user?.role]);

  return (
    <div className={`mg-app mg-t-glass${collapsed ? " is-collapsed" : ""}${drawer ? " has-drawer" : ""}`}>
      <button type="button" className="mg-backdrop" aria-label="Menyuni yopiş" onClick={() => setDrawer(false)} />
      <aside className={`mg-sidebar${drawer ? " is-open" : ""}`}>
        <a href={panelPath(visibleNav[0].path)} className="mg-brand" title={`Today Ta’lim — ${panelName}`}>
          <span className="mg-brand-mark"><GraduationCap size={22} /></span>
          <span>
            <b>Today Ta’lim</b>
            <small>{panelName.toUpperCase()}</small>
          </span>
        </a>

        <nav className="mg-nav" aria-label="Menejer menyusi">
          {sections.map((section) => (
            <NavGroup key={section} id={`manager-${section}`} title={section} defaultOpen hasActive={visibleNav.some((item) => item.section === section && (isHere(item.path) || inGroup(item, pathname)))}>
              {visibleNav.filter((item) => item.section === section).map(({ label, path, icon: Icon, tabs }) => (
                <NavLink
                  key={path}
                  to={panelPath(path)}
                  title={label}
                  className={({ isActive }) => `mg-nav-link${isActive || inGroup({ tabs }, pathname) ? " is-active" : ""}`}
                >
                  <Icon size={20} />
                  <span>{label}</span>
                  {(path === "/admin/untested" || tabs?.some((tab) => tab.path === panelPath("/admin/untested"))) && untested > 0 && <b className="mg-nav-badge" aria-label={`${untested} ta imtihonsiz`}>{untested}</b>}
                </NavLink>
              ))}
            </NavGroup>
          ))}
        </nav>

        <div className="mg-side-foot">
          <UserBlock name={user?.fullName ?? "Menejer"} roleLabel={branch ? `${roleName} · ${branch}` : roleName} onLogout={() => { logoutAdmin(true); navigate('/login', { replace: true }); }} />
        </div>
      </aside>

      <main className="mg-main">
        <header className="mg-topbar">
          <div className="mg-topbar-left">
            <button type="button" className="mg-menu-btn" aria-label="Menyuni oçiş" aria-expanded={drawer} onClick={() => setDrawer(true)}><Menu size={20} /></button>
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
            <span className="mg-topbar-label">{branch ? `Filial · ${branch}` : isHead ? 'Barça filiallar' : 'Filial boşqaruvi'}</span>
            <h1>{panelName}</h1>
            </div>
          </div>
          <div className="mg-topbar-right">
            <HeaderMonthStats />
            <span className="mg-date"><CalendarRange size={16} />{todayLabel()}</span>
            <KpiPill />
            <NotificationBell tasksHref={panelPath('/admin/tasks')} />
            <span className="mg-role"><i />{roleName}</span>
          </div>
        </header>

        <section className="mg-content">
          {foreign ? <Navigate to={panelPath(visibleNav[0].path)} replace /> : <><SectionTabs tabs={tabsNow} /><Outlet /></>}
        </section>
      </main>
    </div>
  );
}
