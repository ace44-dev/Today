import { useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  BookOpenCheck,
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  DoorOpen,
  Gift,
  FileCheck2,
  GraduationCap,
  Handshake,
  PanelLeftClose,
  PanelLeftOpen,
  UserPlus,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import { getAdminUser, logoutAdmin } from '../services/auth';
import UserBlock from '../components/UserBlock';
import NotificationBell from '../components/NotificationBell';
import './manager-shell.css';
import './manager-glass.css';
import { panelPath } from '../services/subdomains';
import NavGroup from '../components/NavGroup';

interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  section: string;
}

/** Menejer — bitta filial rahbari: vazifani superadmindan oladi, o‘qituvchilarga topshiradi. */
const navigation: NavItem[] = [
  { section: "ASOSIY", label: "Vazifalar", path: "/admin/tasks", icon: ClipboardCheck },
  { section: "O‘QUVCHI YO‘LI", label: "Qabul", path: "/admin/students", icon: UserPlus },
  { section: "O‘QUVCHI YO‘LI", label: "Guruhga qo‘yish", path: "/admin/deals", icon: Handshake },
  { section: "O‘QUVCHI YO‘LI", label: "Guruhlar", path: "/admin/groups", icon: UsersRound },
  { section: "O‘QUVCHI YO‘LI", label: "Davomat", path: "/admin/attendance", icon: CalendarCheck },
  { section: "NATIJA VA MOLIYA", label: "Natijalar", path: "/admin/results", icon: FileCheck2 },
  { section: "NATIJA VA MOLIYA", label: "Tadbirlar", path: "/admin/events", icon: CalendarDays },
  { section: "NATIJA VA MOLIYA", label: "Moliya", path: "/admin/finance", icon: Wallet },
  { section: "SOZLASH", label: "Sinflar", path: "/admin/rooms", icon: DoorOpen },
  { section: "SOZLASH", label: "Kurs rejasi", path: "/admin/course-plans", icon: BookOpenCheck },
  { section: "SOZLASH", label: "Do‘kon", path: "/admin/shop", icon: Gift },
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
  const user = getAdminUser();
  const branch = user?.branchName?.trim();
  const { pathname } = useLocation();
  const plain = pathname.replace(/\/$/, '');
  const isHere = (path: string) => { const full = panelPath(path).replace(/\/$/, ''); return plain === full || plain.startsWith(`${full}/`); };
  const sections = Array.from(new Set(navigation.map((item) => item.section)));

  return (
    <div className={`mg-app mg-t-glass${collapsed ? " is-collapsed" : ""}`}>
      <aside className="mg-sidebar">
        <a href={panelPath(navigation[0].path)} className="mg-brand" title="Today Ta’lim — Menejer paneli">
          <span className="mg-brand-mark"><GraduationCap size={22} /></span>
          <span>
            <b>Today Ta’lim</b>
            <small>MENEJER PANELI</small>
          </span>
        </a>

        <nav className="mg-nav" aria-label="Menejer menyusi">
          {sections.map((section) => (
            <NavGroup key={section} id={`manager-${section}`} title={section} defaultOpen={section !== "SOZLASH"} hasActive={navigation.some((item) => item.section === section && isHere(item.path))}>
              {navigation.filter((item) => item.section === section).map(({ label, path, icon: Icon }) => (
                <NavLink
                  key={path}
                  to={panelPath(path)}
                  title={label}
                  className={({ isActive }) => `mg-nav-link${isActive ? " is-active" : ""}`}
                >
                  <Icon size={20} />
                  <span>{label}</span>
                </NavLink>
              ))}
            </NavGroup>
          ))}
        </nav>

        <div className="mg-side-foot">
          <UserBlock name={user?.fullName ?? "Menejer"} roleLabel={branch ? `Menejer · ${branch}` : "Menejer"} onLogout={() => { logoutAdmin(true); navigate('/login', { replace: true }); }} />
        </div>
      </aside>

      <main className="mg-main">
        <header className="mg-topbar">
          <div className="mg-topbar-left">
            <button
              type="button"
              className="mg-collapse"
              aria-label={collapsed ? "Yon menyuni ochish" : "Yon menyuni yopish"}
              aria-expanded={!collapsed}
              title={collapsed ? "Yon menyuni ochish" : "Yon menyuni yopish"}
              onClick={() => setCollapsed((value) => { localStorage.setItem(COLLAPSE_KEY, value ? "0" : "1"); return !value; })}
            >
              {collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
            </button>
            <div>
            <span className="mg-topbar-label">{branch ? `Filial · ${branch}` : 'Filial boshqaruvi'}</span>
            <h1>Menejer paneli</h1>
            </div>
          </div>
          <div className="mg-topbar-right">
            <span className="mg-date"><CalendarRange size={16} />{todayLabel()}</span>
            <NotificationBell tasksHref={panelPath('/admin/tasks')} />
            <span className="mg-role"><i />Menejer</span>
          </div>
        </header>

        <section className="mg-content">
          <Outlet />
        </section>
      </main>
    </div>
  );
}
