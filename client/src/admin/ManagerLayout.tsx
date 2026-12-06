import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  CalendarCheck,
  CalendarDays,
  ClipboardCheck,
  DoorOpen,
  ExternalLink,
  FileCheck2,
  GraduationCap,
  Gavel,
  MessageSquare,
  Settings,
  UserPlus,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import { getAdminUser, logoutAdmin } from '../services/auth';
import NotificationBell from '../components/NotificationBell';
import { isPanelHost, moduleUrl, panelPath } from '../services/subdomains';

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
  { section: "QABUL VA O‘QUV", label: "Guruhlar", path: "/admin/groups", icon: UsersRound },
  { section: "QABUL VA O‘QUV", label: "Davomat", path: "/admin/attendance", icon: CalendarCheck },
  { section: "QABUL VA O‘QUV", label: "Sinflar", path: "/admin/rooms", icon: DoorOpen },
  { section: "NATIJA VA TADBIR", label: "Natijalar", path: "/admin/results", icon: FileCheck2 },
  { section: "NATIJA VA TADBIR", label: "Tadbirlar", path: "/admin/events", icon: CalendarDays },
  { section: "MOLIYA VA ALOQA", label: "Moliya", path: "/admin/finance", icon: Wallet },
  { section: "MOLIYA VA ALOQA", label: "Xabarlar", path: "/admin/messages", icon: MessageSquare },
  { section: "TIZIM", label: "Sozlamalar", path: "/admin/settings", icon: Settings },
];

export default function ManagerLayout() {
  const navigate = useNavigate();
  const user = getAdminUser();
  const host = window.location.hostname.toLowerCase();
  const isPanelSubdomain = isPanelHost(host) || host.startsWith('qabul.');
  const publicSiteUrl = isPanelSubdomain
    ? `${window.location.protocol}//${window.location.hostname.replace(/^(superadmin|manager|qabul)\./, '')}${window.location.port ? `:${window.location.port}` : ''}`
    : '/';
  const branch = user?.branchName?.trim();

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <a href={panelPath(navigation[0].path)} className="admin-brand">
          <span className="admin-brand-icon"><GraduationCap size={25} /></span>
          <span>
            <strong>Today Ta’lim</strong>
            <small>MENEJER PANELI</small>
          </span>
        </a>

        <nav className="admin-nav">
          {navigation.map(({ label, path, icon: Icon, section }, index) => (
            <div key={path} className="contents">
              {(index === 0 || navigation[index - 1].section !== section) && (
                <div className="admin-menu-title">{section}</div>
              )}
              <NavLink
                to={panelPath(path)}
                className={({ isActive }) => `admin-nav-link ${isActive ? "active" : ""}`}
              >
                <Icon size={19} />
                <span>{label}</span>
              </NavLink>
            </div>
          ))}
        </nav>

        <div className="admin-sidebar-bottom">
          <div className="admin-profile">
            <div className="admin-avatar">{(user?.fullName ?? "M").charAt(0).toUpperCase()}</div>
            <div>
              <strong>{user?.fullName ?? "Menejer"}</strong>
              <small>{branch ? `Menejer · ${branch}` : "Menejer"}</small>
            </div>
          </div>
          <a className="admin-site-link" href={moduleUrl('yurist', '/')}>
            <Gavel size={16} />
            Yuridik bo‘lim
          </a>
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
            <span className="admin-topbar-label">{branch ? `FILIAL · ${branch.toUpperCase()}` : 'FILIAL BOSHQARUVI'}</span>
            <h1>Menejer paneli</h1>
          </div>
          <div className="flex items-center gap-3">
            <NotificationBell tasksHref={panelPath('/admin/tasks')} />
            <span className="admin-status">
              <span />
              Menejer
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
