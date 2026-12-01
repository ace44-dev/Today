import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  BookOpen,
  ClipboardList,
  CalendarDays,
  Users,
  GraduationCap,
  ExternalLink,
} from "lucide-react";

import { isAdminLoggedIn, logoutAdmin } from '../services/auth';
import { logoutQabul } from '../services/qabulAuth';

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
    icon: GraduationCap,
  },
  {
    label: "Menejer: ro‘yxatga olish",
    path: "/admin/manager",
    icon: Users,
  },
  {
    label: "Examiner paneli",
    path: "/admin/examiner",
    icon: ClipboardList,
  },
];

export default function AdminLayout() {
  const navigate = useNavigate();
  const isAdminUser = isAdminLoggedIn();
  const isAdminSubdomain = window.location.hostname.toLowerCase().startsWith('admin.');
  const visibleNavigation = isAdminUser
    ? navigation
    : navigation.filter(({ path }) => path.endsWith('/manager') || path.endsWith('/examiner'));
  const adminPath = (path: string) => isAdminSubdomain ? path.replace(/^\/admin\/?/, '/') : path;
  const homePath = isAdminUser ? adminPath('/admin') : adminPath('/admin/manager');
  const publicSiteUrl = isAdminSubdomain
    ? `${window.location.protocol}//${window.location.hostname.slice('admin.'.length)}${window.location.port ? `:${window.location.port}` : ''}`
    : '/';

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <Link to={homePath} className="admin-brand">
          <span className="admin-brand-icon">
            <GraduationCap size={25} />
          </span>
          <span>
            <strong>Today Ta’lim</strong>
            <small>ADMIN PANEL</small>
          </span>
        </Link>

        <div className="admin-menu-title">ASOSIY MENYU</div>

        <nav className="admin-nav">
          {visibleNavigation.map(({ label, path, icon: Icon, end }) => (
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
              <strong>{isAdminUser ? 'Administrator' : 'Qabul xodimi'}</strong>
              <small>Ta’lim markazi</small>
            </div>
          </div>
          <a className="admin-site-link" href={publicSiteUrl}>
            <ExternalLink size={16} />
            Asosiy saytga qaytish
          </a>
          <button type="button" onClick={() => { if (isAdminUser) logoutAdmin(); else logoutQabul(); navigate('/login', { replace: true }); }} className="admin-site-link">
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
