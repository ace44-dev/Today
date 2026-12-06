import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  BookOpen,
  ClipboardList,
  CalendarDays,
  Users,
  GraduationCap,
  ExternalLink,
  UserPlus,
  FileCheck2,
  UsersRound,
  ShieldCheck,
  BookMarked,
  Printer,
  DoorOpen,
  CircleHelp,
  Wallet,
  BarChart3,
  Settings,
  ClipboardCheck,
  CalendarCheck,
  MessageSquare,
  Gavel,
  Globe,
  type LucideIcon,
} from "lucide-react";

import { getAdminUser, logoutAdmin, type AppRole } from '../services/auth';
import NotificationBell from '../components/NotificationBell';
import { isPanelHost, moduleUrl, panelPath } from '../services/subdomains';

const ROLE_LABELS: Record<AppRole, string> = {
  superadmin: "Superadmin",
  manager: "Menejer",
  examiner: "Examiner",
  teacher: "O‘qituvchi",
  publisher: "Nashriyot (tipografiya)",
  author: "Savol tuzuvchi",
  yurist: "Yurist",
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

const ALL: AppRole[] = ["superadmin", "manager", "examiner", "publisher", "author"];

const navigation: NavItem[] = [
  { section: "ASOSIY", label: "Boshqaruv paneli", path: "/admin", icon: LayoutDashboard, roles: ["superadmin"], end: true },
  { section: "ASOSIY", label: "Vazifalar", path: "/admin/tasks", icon: ClipboardCheck, roles: ALL },
  { section: "QABUL VA O‘QUV", label: "Qabul", path: "/admin/students", icon: UserPlus, roles: ["superadmin", "manager"] },
  { section: "QABUL VA O‘QUV", label: "Imtihon", path: "/admin/exam", icon: FileCheck2, roles: ["superadmin", "manager", "examiner"] },
  { section: "QABUL VA O‘QUV", label: "Guruhlar", path: "/admin/groups", icon: UsersRound, roles: ["superadmin", "manager"] },
  { section: "QABUL VA O‘QUV", label: "Davomat", path: "/admin/attendance", icon: CalendarCheck, roles: ["superadmin", "manager"] },
  { section: "QABUL VA O‘QUV", label: "Sinflar", path: "/admin/rooms", icon: DoorOpen, roles: ["superadmin", "manager"] },
  { section: "KITOBLAR", label: "Kitoblar", path: "/admin/books", icon: BookMarked, roles: ["superadmin", "manager"] },
  { section: "KITOBLAR", label: "Buyurtmalar", path: "/admin/book-orders", icon: Printer, roles: ["superadmin", "manager"] },
  { section: "AKADEMIK", label: "Kurslar", path: "/admin/courses", icon: BookOpen, roles: ["superadmin"] },
  { section: "AKADEMIK", label: "Dars jadvali", path: "/admin/schedule", icon: CalendarDays, roles: ["superadmin"] },
  { section: "AKADEMIK", label: "Natijalar (tekshiruv)", path: "/admin/results", icon: FileCheck2, roles: ["superadmin", "manager"] },
  { section: "AKADEMIK", label: "Tadbirlar", path: "/admin/events", icon: CalendarDays, roles: ["superadmin", "manager"] },
  { section: "AKADEMIK", label: "O‘qituvchilar", path: "/admin/teachers", icon: Users, roles: ["superadmin"] },
  { section: "AKADEMIK", label: "Test savollari", path: "/admin/questions", icon: CircleHelp, roles: ["superadmin", "author"] },
  { section: "ARIZALAR", label: "Sayt ma‘lumotlari", path: "/admin/site", icon: Globe, roles: ["superadmin"] },
  { section: "ARIZALAR", label: "Arizalar", path: "/admin/applications", icon: ClipboardList, roles: ["superadmin"] },
  { section: "MOLIYA VA HISOBOT", label: "Moliya", path: "/admin/finance", icon: Wallet, roles: ["superadmin", "manager"] },
  { section: "MOLIYA VA HISOBOT", label: "Hisobotlar", path: "/admin/reports", icon: BarChart3, roles: ["superadmin"] },
  { section: "ARIZALAR", label: "Xabarlar", path: "/admin/messages", icon: MessageSquare, roles: ["superadmin", "manager"] },
  { section: "TIZIM", label: "Foydalanuvchilar", path: "/admin/users", icon: ShieldCheck, roles: ["superadmin"] },
  { section: "TIZIM", label: "Sozlamalar", path: "/admin/settings", icon: Settings, roles: ALL },
];

export default function AdminLayout() {
  const navigate = useNavigate();
  const user = getAdminUser();
  const role = user?.role ?? "superadmin";
  const isAdminSubdomain = isPanelHost();
  const isPanelSubdomain = isAdminSubdomain || window.location.hostname.toLowerCase().startsWith('qabul.');
  const publicSiteUrl = isPanelSubdomain
    ? `${window.location.protocol}//${window.location.hostname.replace(/^(superadmin|manager|qabul)\./, '')}${window.location.port ? `:${window.location.port}` : ''}`
    : '/';
  const items = navigation.filter((item) => item.roles.includes(role));

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <a href={panelPath(items[0]?.path ?? '/admin')} className="admin-brand">
          <span className="admin-brand-icon">
            <GraduationCap size={25} />
          </span>
          <span>
            <strong>Today Ta’lim</strong>
            <small>{ROLE_LABELS[role].toUpperCase()}</small>
          </span>
        </a>

        <nav className="admin-nav">
          {items.map(({ label, path, icon: Icon, end, section }, index) => (
            <div key={path} className="contents">
              {(index === 0 || items[index - 1].section !== section) && (
                <div className="admin-menu-title">{section}</div>
              )}
              <NavLink
                to={panelPath(path)}
                end={end}
                className={({ isActive }) =>
                  `admin-nav-link ${isActive ? "active" : ""}`
                }
              >
                <Icon size={19} />
                <span>{label}</span>
              </NavLink>
            </div>
          ))}
        </nav>

        <div className="admin-sidebar-bottom">
          <div className="admin-profile">
            <div className="admin-avatar">{(user?.fullName ?? "A").charAt(0).toUpperCase()}</div>
            <div>
              <strong>{user?.fullName ?? ROLE_LABELS[role]}</strong>
              <small>{ROLE_LABELS[role]}</small>
            </div>
          </div>
          {(role === 'superadmin' || role === 'manager') && (
            <a className="admin-site-link" href={moduleUrl('yurist', '/')}>
              <Gavel size={16} />
              Yuridik bo‘lim
            </a>
          )}
          {(role === 'publisher' || role === 'superadmin') && (
            <a className="admin-site-link" href={moduleUrl('publisher', '/')}>
              <Printer size={16} />
              Nashriyot portali
            </a>
          )}
          <a className="admin-site-link" href={publicSiteUrl}>
            <ExternalLink size={16} />
            Asosiy saytga qaytish
          </a>
          <button type="button" onClick={() => { logoutAdmin(); navigate('/login', { replace: true }); }} className="admin-site-link">
            Chiqish
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <div>
            <span className="admin-topbar-label">TODAY TA’LIM MARKAZI</span>
            <h1>Ma’muriy boshqaruv</h1>
          </div>
          <div className="flex items-center gap-3">
            <NotificationBell tasksHref={panelPath('/admin/tasks')} />
            <span className="admin-status">
              <span />
              {ROLE_LABELS[role]}
            </span>
          </div>
        </header>

        <section className="admin-content">
          <Outlet />
        </section>
      </main>
    </div>
  );
}
