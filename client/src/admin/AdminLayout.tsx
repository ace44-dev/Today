import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  BookOpen,
  ClipboardList,
  CalendarDays,
  Users,
  GraduationCap,
  ExternalLink,
} from "lucide-react";

import { logoutAdmin } from '../services/auth';

const navigation = [
  {
    label: "Boshqaruv paneli",
    path: "/admin",
    icon: LayoutDashboard,
    end: true,
  },
  {
    label: "Kurslar",
    path: "/admin/courses",
    icon: BookOpen,
  },
  {
    label: "Arizalar",
    path: "/admin/applications",
    icon: ClipboardList,
  },
  {
    label: "Dars jadvali",
    path: "/admin/schedule",
    icon: CalendarDays,
  },
  {
    label: "O‘qituvchilar",
    path: "/admin/teachers",
    icon: Users,
  },
];

export default function AdminLayout() {
  const navigate = useNavigate();
  const isAdminSubdomain = window.location.hostname.toLowerCase().startsWith('admin.');
  const adminPath = (path: string) => isAdminSubdomain ? path.replace(/^\/admin\/?/, '/') : path;
  const publicSiteUrl = isAdminSubdomain
    ? `${window.location.protocol}//${window.location.hostname.slice('admin.'.length)}${window.location.port ? `:${window.location.port}` : ''}`
    : '/';

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
          <a href={adminPath('/admin')} className="admin-brand">
          <span className="admin-brand-icon">
            <GraduationCap size={25} />
          </span>
          <span>
            <strong>Today Ta’lim</strong>
            <small>ADMIN PANEL</small>
          </span>
        </a>

        <div className="admin-menu-title">ASOSIY MENYU</div>

        <nav className="admin-nav">
          {navigation.map(({ label, path, icon: Icon, end }) => (
            <NavLink
              key={path}
              to={adminPath(path)}
              end={end}
              className={({ isActive }) =>
                `admin-nav-link ${isActive ? "active" : ""}`
              }
            >
              <Icon size={19} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="admin-sidebar-bottom">
          <div className="admin-profile">
            <div className="admin-avatar">A</div>
            <div>
              <strong>Administrator</strong>
              <small>Ta’lim markazi</small>
            </div>
          </div>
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
          <span className="admin-status">
            <span />
            Boshqaruv paneli
          </span>
        </header>

        <section className="admin-content">
          <Outlet />
        </section>
      </main>
    </div>
  );
}
