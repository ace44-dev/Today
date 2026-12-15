import { useState } from "react";
import AvatarFace from '../components/AvatarFace'
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  RotateCcw,
  Gauge,
  BookOpen,
  ClipboardList,
  CalendarDays,
  Users,
  GraduationCap,
  ExternalLink,
  UserPlus,
  Banknote,
  Handshake,
  BookOpenCheck,
  CircleCheckBig,
  FileCheck2,
  Tablet,
  UsersRound,
  ShieldCheck,
  BookMarked,
  Printer,
  DoorOpen,
  Gift,
  CircleHelp,
  Wallet,
  Settings,
  ClipboardCheck,
  CalendarCheck,
  MessageSquare,
  Gavel,
  Globe,
  LineChart,
  CalendarRange,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  type LucideIcon,
} from "lucide-react";

import { getAdminUser, logoutAdmin, type AppRole } from '../services/auth';
import NotificationBell from '../components/NotificationBell';
import { isPanelHost, moduleUrl, panelPath } from '../services/subdomains';
import NavGroup from '../components/NavGroup';
import './manager-shell.css';
import './manager-glass.css';

const ROLE_LABELS: Record<AppRole, string> = {
  superadmin: "Superadmin",
  manager: "Menejer",
  examiner: "Examiner",
  teacher: "O‘qituvchi",
  publisher: "Nashriyot (tipografiya)",
  author: "Savol tuzuvchi",
  yurist: "Yurist",
  accountant: "Buxgalter",
  support_teacher: "Support teacher",
  warehouse: "Ombor mudiri",
  branch: "Filial",
  tablet: "Imtihon plansheti",
};

interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  roles: AppRole[];
  section: string;
  end?: boolean;
}

const ALL: AppRole[] = ["superadmin", "manager", "examiner", "publisher"];

const navigation: NavItem[] = [
  { section: "ASOSIY", label: "Boshqaruv paneli", path: "/admin", icon: LayoutDashboard, roles: ["superadmin"], end: true },
  { section: "ASOSIY", label: "Analitika", path: "/admin/analytics", icon: LineChart, roles: ["superadmin"] },
  { section: "ASOSIY", label: "KPI", path: "/admin/kpi", icon: Gauge, roles: ["superadmin"] },
  { section: "ASOSIY", label: "Xodimlar", path: "/admin/users", icon: ShieldCheck, roles: ["superadmin"] },
  { section: "ASOSIY", label: "Oyliklar", path: "/admin/salaries", icon: Banknote, roles: ["superadmin"] },
  { section: "ASOSIY", label: "Vazifalar", path: "/admin/tasks", icon: ClipboardCheck, roles: ALL },
  { section: "QABUL VA O‘QUV", label: "Qabul", path: "/admin/students", icon: UserPlus, roles: ["manager"] },
  { section: "QABUL VA O‘QUV", label: "Guruh kutayotganlar", path: "/admin/deals", icon: Handshake, roles: ["manager"] },
  { section: "QABUL VA O‘QUV", label: "Kurs rejasi", path: "/admin/course-plans", icon: BookOpenCheck, roles: ["superadmin", "manager"] },
  { section: "IMTIHON", label: "Bugungi imtihonlar", path: "/admin/exam", icon: FileCheck2, roles: ["superadmin", "examiner"], end: true },
  { section: "IMTIHON", label: "Imtihon tayinlash", path: "/admin/exam/events", icon: ClipboardList, roles: ["superadmin", "examiner"] },
  { section: "IMTIHON", label: "Planshetlar", path: "/admin/exam/tablets", icon: Tablet, roles: ["superadmin", "examiner"] },
  { section: "IMTIHON", label: "Natijalar", path: "/admin/exam/results", icon: CircleCheckBig, roles: ["superadmin", "examiner"] },
  { section: "QABUL VA O‘QUV", label: "Guruhlar", path: "/admin/groups", icon: UsersRound, roles: ["manager"] },
  { section: "QABUL VA O‘QUV", label: "Davomat", path: "/admin/attendance", icon: CalendarCheck, roles: ["superadmin", "manager"] },
  { section: "QABUL VA O‘QUV", label: "Davomat olish", path: "/admin/attendance-desk", icon: ClipboardCheck, roles: ["manager"] },
  { section: "QABUL VA O‘QUV", label: "Qoldirilgan darslar", path: "/admin/makeups", icon: RotateCcw, roles: ["manager"] },
  { section: "QABUL VA O‘QUV", label: "Sinflar", path: "/admin/rooms", icon: DoorOpen, roles: ["manager"] },
  { section: "QABUL VA O‘QUV", label: "Do‘kon", path: "/admin/shop", icon: Gift, roles: ["superadmin", "manager"] },
  { section: "KITOBLAR", label: "Kitoblar", path: "/admin/books", icon: BookMarked, roles: ["superadmin", "manager"] },
  { section: "KITOBLAR", label: "Buyurtmalar", path: "/admin/book-orders", icon: Printer, roles: ["superadmin", "manager"] },
  { section: "AKADEMIK", label: "Kurslar", path: "/admin/courses", icon: BookOpen, roles: ["superadmin"] },
  { section: "AKADEMIK", label: "Dars jadvali", path: "/admin/schedule", icon: CalendarDays, roles: ["superadmin"] },
  { section: "AKADEMIK", label: "Natijalar (tekshiruv)", path: "/admin/results", icon: FileCheck2, roles: ["superadmin", "manager"] },
  { section: "AKADEMIK", label: "Tadbirlar", path: "/admin/events", icon: CalendarDays, roles: ["superadmin", "manager"] },
  { section: "AKADEMIK", label: "O‘qituvchilar", path: "/admin/teachers", icon: Users, roles: ["superadmin"] },
  { section: "ARIZALAR", label: "Sayt ma‘lumotlari", path: "/admin/site", icon: Globe, roles: ["superadmin"] },
  { section: "ARIZALAR", label: "Arizalar", path: "/admin/applications", icon: ClipboardList, roles: ["superadmin"] },
  { section: "MOLIYA VA HISOBOT", label: "Moliya", path: "/admin/finance", icon: Wallet, roles: ["superadmin", "manager"] },
  { section: "ARIZALAR", label: "Xabarlar", path: "/admin/messages", icon: MessageSquare, roles: ["superadmin", "manager"] },
  { section: "TIZIM", label: "Sozlamalar", path: "/admin/settings", icon: Settings, roles: ALL },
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
  const user = getAdminUser();
  const role = user?.role ?? "superadmin";
  const isAdminSubdomain = isPanelHost();
  const isPanelSubdomain = isAdminSubdomain || window.location.hostname.toLowerCase().startsWith('qabul.');
  const publicSiteUrl = isPanelSubdomain
    ? `${window.location.protocol}//${window.location.hostname.replace(/^(superadmin|manager|qabul)\./, '')}${window.location.port ? `:${window.location.port}` : ''}`
    : '/';
  const items = navigation.filter((item) => item.roles.includes(role));
  const sections = Array.from(new Set(items.map((item) => item.section)));
  const plain = pathname.replace(/\/$/, '');
  const isHere = (path: string, end?: boolean) => { const full = panelPath(path).replace(/\/$/, ''); return end ? plain === full : plain === full || plain.startsWith(`${full}/`); };
  const current = [...items].reverse().find((item) => {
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
          {sections.map((section, index) => (
            <NavGroup key={section} id={`admin-${section}`} title={section} defaultOpen={index === 0} hasActive={items.some((item) => item.section === section && isHere(item.path, item.end))}>
              {items.filter((item) => item.section === section).map(({ label, path, icon: Icon, end }) => (
                <NavLink key={path} to={panelPath(path)} end={end} title={label} className={({ isActive }) => `mg-nav-link${isActive ? " is-active" : ""}`}>
                  <Icon size={20} />
                  <span>{label}</span>
                </NavLink>
              ))}
            </NavGroup>
          ))}
        </nav>

        <div className="mg-side-foot">
          <div className="mg-user">
            <div className="mg-avatar"><AvatarFace fallback={(user?.fullName ?? "A").charAt(0).toUpperCase()} /></div>
            <div>
              <b>{user?.fullName ?? ROLE_LABELS[role]}</b>
              <small>{ROLE_LABELS[role]}</small>
            </div>
            <button type="button" title="Chiqish" aria-label="Chiqish" className="mg-user-exit" onClick={() => { logoutAdmin(true); navigate('/login', { replace: true }); }}>
              <LogOut size={18} />
            </button>
          </div>
          <div className="mg-side-row">
          {(role === 'superadmin' || role === 'manager') && (
            <a className="mg-side-btn" href={moduleUrl('yurist', '/')} title="Yuridik bo‘lim">
              <Gavel size={18} />
              <span>Yuridik bo‘lim</span>
            </a>
          )}
          {role === 'superadmin' && (
            <a className="mg-side-btn" href={moduleUrl('author', '/')} title="Savol tuzuvchi paneli">
              <CircleHelp size={18} />
              <span>Savol tuzuvchi paneli</span>
            </a>
          )}
          {(role === 'publisher' || role === 'superadmin') && (
            <a className="mg-side-btn" href={moduleUrl('publisher', '/')} title="Nashriyot portali">
              <Printer size={18} />
              <span>Nashriyot portali</span>
            </a>
          )}
          <a className="mg-side-btn" href={publicSiteUrl} title="Asosiy saytga qaytish">
            <ExternalLink size={18} />
            <span>Asosiy saytga qaytish</span>
          </a>
          </div>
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
              <span className="mg-topbar-label">Today Ta’lim markazi</span>
              <h1>{current?.label ?? "Ma’muriy boshqaruv"}</h1>
            </div>
          </div>
          <div className="mg-topbar-right">
            <span className="mg-date"><CalendarRange size={16} />{todayLabel()}</span>
            <NotificationBell tasksHref={panelPath('/admin/tasks')} />
            <span className="mg-role"><i />{ROLE_LABELS[role]}</span>
          </div>
        </header>

        <section className="mg-content">
          <Outlet />
        </section>
      </main>
    </div>
  );
}
