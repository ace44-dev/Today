import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { MonitorPlay, BookOpenCheck, CalendarCheck, CalendarDays, CalendarRange, ClipboardCheck, DoorOpen, Gift, FileCheck2, GraduationCap, AlarmClockOff, ArrowRightLeft, Users, Handshake, Menu, UserCheck, CalendarClock, PanelLeftClose, PanelLeftOpen, UserPlus, UsersRound, Wallet, type LucideIcon, MessageSquarePlus, Landmark, ShieldAlert } from "lucide-react";

import { getAdminUser, logoutAdmin } from '../services/auth';
import UserBlock from '../components/UserBlock';
import NotificationBell from '../components/NotificationBell';
import HeaderMonthStats from '../components/HeaderMonthStats';
import KpiPill from '../results/KpiPill';
import './manager-shell.css';
import './manager-glass.css';
import { panelPath } from '../services/subdomains';
import NavGroup from '../components/NavGroup';
import { useUntestedCount } from '../lib/useUntestedCount';

interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  section: string;
  /** Faqat bosh menejerga. */
  headOnly?: boolean;
  /** Faqat oddiy (servis) menejerga, bosh menejerga emas. */
  serviceOnly?: boolean;
}

/** Menejer — bitta filial rahbari: vazifani superadmindan oladi, o‘qituvchilarga topshiradi. */
const navigation: NavItem[] = [
  { section: "ASOSIY", label: "Vazifalar", path: "/admin/tasks", icon: ClipboardCheck },
  { section: "ÖQUVÇI YÖLI", label: "Qabul", path: "/admin/students", icon: UserPlus },
  { section: "ÖQUVÇI YÖLI", label: "Imtihonsiz qolganlar", path: "/admin/untested", icon: AlarmClockOff },
  { section: "ÖQUVÇI YÖLI", label: "Öquvçilar", path: "/admin/roster", icon: Users },
  { section: "ÖQUVÇI YÖLI", label: "Guruhga qöyiş", path: "/admin/deals", icon: Handshake },
  { section: "ÖQUVÇI YÖLI", label: "Guruhlar", path: "/admin/groups", icon: UsersRound },
  { section: "ÖQUVÇI YÖLI", label: "Ko‘çirişlar", path: "/admin/transfers", icon: ArrowRightLeft, serviceOnly: true },
  { section: "DAVOMAT", label: "Öquvçilar davomati", path: "/admin/attendance", icon: CalendarCheck },
  { section: "DAVOMAT", label: "Darslar nazorati", path: "/admin/lesson-control", icon: MonitorPlay },
  { section: "DAVOMAT", label: "Xodimlar davomati", path: "/admin/staff-attendance", icon: UserCheck },
  { section: "DAVOMAT", label: "Xodim ruxsatlari", path: "/admin/staff-leaves", icon: CalendarClock },
  { section: "NATIJA VA MOLIYA", label: "Natijalar", path: "/admin/results", icon: FileCheck2 },
  { section: "NATIJA VA MOLIYA", label: "Tugatilgan guruhlar", path: "/admin/ended-groups", icon: GraduationCap },
  { section: "NATIJA VA MOLIYA", label: "Tadbirlar", path: "/admin/events", icon: CalendarDays },
  { section: "NATIJA VA MOLIYA", label: "Moliya", path: "/admin/finance", icon: Wallet },
  { section: "NATIJA VA MOLIYA", label: "Saqlab qolish", path: "/admin/retention", icon: UserCheck },
  { section: "NATIJA VA MOLIYA", label: "Murojaatlar", path: "/admin/tickets", icon: MessageSquarePlus },
  { section: "NATIJA VA MOLIYA", label: "Avans / Qarz", path: "/admin/credit", icon: Landmark },
  { section: "NATIJA VA MOLIYA", label: "KPI tekşiruvi", path: "/admin/kpi-review", icon: ShieldAlert, headOnly: true },
  { section: "SOZLASH", label: "Sinflar", path: "/admin/rooms", icon: DoorOpen, headOnly: true },
  { section: "SOZLASH", label: "Kurs rejasi", path: "/admin/course-plans", icon: BookOpenCheck },
  { section: "SOZLASH", label: "Dökon", path: "/admin/shop", icon: Gift, headOnly: true },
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
  const { pathname } = useLocation();
  const plain = pathname.replace(/\/$/, '');
  const isHere = (path: string) => { const full = panelPath(path).replace(/\/$/, ''); return plain === full || plain.startsWith(`${full}/`); };
  const visibleNav = navigation.filter((item) => (!item.headOnly || user?.role === "head_manager") && (!item.serviceOnly || user?.role !== "head_manager"));
  const sections = Array.from(new Set(visibleNav.map((item) => item.section)));
  const untested = useUntestedCount(true);
  useEffect(() => { setDrawer(false); }, [pathname]);

  return (
    <div className={`mg-app mg-t-glass${collapsed ? " is-collapsed" : ""}${drawer ? " has-drawer" : ""}`}>
      <button type="button" className="mg-backdrop" aria-label="Menyuni yopiş" onClick={() => setDrawer(false)} />
      <aside className={`mg-sidebar${drawer ? " is-open" : ""}`}>
        <a href={panelPath(navigation[0].path)} className="mg-brand" title="Today Ta’lim — Menejer paneli">
          <span className="mg-brand-mark"><GraduationCap size={22} /></span>
          <span>
            <b>Today Ta’lim</b>
            <small>MENEJER PANELI</small>
          </span>
        </a>

        <nav className="mg-nav" aria-label="Menejer menyusi">
          {sections.map((section) => (
            <NavGroup key={section} id={`manager-${section}`} title={section} defaultOpen={section !== "SOZLASH"} hasActive={visibleNav.some((item) => item.section === section && isHere(item.path))}>
              {visibleNav.filter((item) => item.section === section).map(({ label, path, icon: Icon }) => (
                <NavLink
                  key={path}
                  to={panelPath(path)}
                  title={label}
                  className={({ isActive }) => `mg-nav-link${isActive ? " is-active" : ""}`}
                >
                  <Icon size={20} />
                  <span>{label}</span>
                  {path === "/admin/untested" && untested > 0 && <b className="mg-nav-badge" aria-label={`${untested} ta imtihonsiz`}>{untested}</b>}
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
            <span className="mg-topbar-label">{branch ? `Filial · ${branch}` : 'Filial boşqaruvi'}</span>
            <h1>Menejer paneli</h1>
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
          <Outlet />
        </section>
      </main>
    </div>
  );
}
