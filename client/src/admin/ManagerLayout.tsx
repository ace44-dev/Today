import { useState } from "react";
import AvatarFace from '../components/AvatarFace'
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  BookOpenCheck,
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  DoorOpen,
  Gift,
  ExternalLink,
  FileCheck2,
  GraduationCap,
  Gavel,
  Handshake,
  LogOut,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  UserPlus,
  UsersRound,
  Wallet,
  type LucideIcon,
  RotateCcw,
} from "lucide-react";

import { getAdminUser, logoutAdmin } from '../services/auth';
import NotificationBell from '../components/NotificationBell';
import './manager-shell.css';
import './manager-glass.css';
import { isPanelHost, moduleUrl, panelPath } from '../services/subdomains';
import NavGroup from '../components/NavGroup';

interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  section: string;
}

/** Menejer — bitta filial rahbari: vazifani superadmindan oladi, o‘qituvchilarga topshiradi. */
const navigation: NavItem[] = [
  { section: "VAZIFALAR", label: "Vazifalar", path: "/admin/tasks", icon: ClipboardCheck },
  { section: "QABUL VA O‘QUV", label: "Qabul", path: "/admin/students", icon: UserPlus },
  { section: "QABUL VA O‘QUV", label: "Guruh kutayotganlar", path: "/admin/deals", icon: Handshake },
  { section: "QABUL VA O‘QUV", label: "Guruhlar", path: "/admin/groups", icon: UsersRound },
  { section: "QABUL VA O‘QUV", label: "Davomat", path: "/admin/attendance", icon: CalendarCheck },
  { section: "QABUL VA O‘QUV", label: "Davomat olish", path: "/admin/attendance-desk", icon: ClipboardCheck },
  { section: "QABUL VA O‘QUV", label: "Qoldirilgan darslar", path: "/admin/makeups", icon: RotateCcw },
  { section: "QABUL VA O‘QUV", label: "Sinflar", path: "/admin/rooms", icon: DoorOpen },
  { section: "QABUL VA O‘QUV", label: "Do‘kon", path: "/admin/shop", icon: Gift },
  { section: "QABUL VA O‘QUV", label: "Kurs rejasi", path: "/admin/course-plans", icon: BookOpenCheck },
  { section: "NATIJA VA TADBIR", label: "Natijalar", path: "/admin/results", icon: FileCheck2 },
  { section: "NATIJA VA TADBIR", label: "Tadbirlar", path: "/admin/events", icon: CalendarDays },
  { section: "MOLIYA VA ALOQA", label: "Moliya", path: "/admin/finance", icon: Wallet },
  { section: "MOLIYA VA ALOQA", label: "Xabarlar", path: "/admin/messages", icon: MessageSquare },
  { section: "TIZIM", label: "Sozlamalar", path: "/admin/settings", icon: Settings },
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
  const host = window.location.hostname.toLowerCase();
  const isPanelSubdomain = isPanelHost(host) || host.startsWith('qabul.');
  const publicSiteUrl = isPanelSubdomain
    ? `${window.location.protocol}//${window.location.hostname.replace(/^(superadmin|manager|qabul)\./, '')}${window.location.port ? `:${window.location.port}` : ''}`
    : '/';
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
          {sections.map((section, index) => (
            <NavGroup key={section} id={`manager-${section}`} title={section} defaultOpen={index === 0} hasActive={navigation.some((item) => item.section === section && isHere(item.path))}>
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
          <div className="mg-user">
            <div className="mg-avatar"><AvatarFace fallback={(user?.fullName ?? "M").charAt(0).toUpperCase()} /></div>
            <div>
              <b>{user?.fullName ?? "Menejer"}</b>
              <small>{branch ? `Menejer · ${branch}` : "Menejer"}</small>
            </div>
            <button
              type="button"
              title="Chiqish"
              aria-label="Chiqish"
              onClick={() => { logoutAdmin(true); navigate('/login', { replace: true }); }}
              className="mg-user-exit"
            >
              <LogOut size={18} />
            </button>
          </div>
          <a className="mg-side-btn" href={moduleUrl('yurist', '/')} title="Yuridik bo‘lim">
            <Gavel size={18} />
            <span>Yuridik bo‘lim</span>
          </a>
          <a className="mg-side-btn" href={publicSiteUrl} title="Asosiy saytga qaytish">
            <ExternalLink size={18} />
            <span>Asosiy saytga qaytish</span>
          </a>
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
