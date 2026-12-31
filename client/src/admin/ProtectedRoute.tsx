import { Navigate, Outlet, useLocation } from 'react-router-dom';
import {
  getAdminToken,
  getUserRole,
  homePathFor,
  isStaffLoggedIn,
  type AppRole,
} from '../services/auth';
import { moduleForRole, panelPath } from '../services/subdomains';
import ModuleRedirect from './ModuleRedirect';

/** Kirmagan bo'lsa loginga, roli mos kelmasa o'z bosh sahifasiga yuboradi. */
export default function ProtectedRoute({ roles }: { roles?: AppRole[] }) {
  const location = useLocation();

  if (!isStaffLoggedIn()) {
    // Kirgan, lekin panel xodimi emas (o'qituvchi, yurist, ombor...) — o'z moduliga.
    const other = getUserRole();
    if (getAdminToken() && other) return <ModuleRedirect module={moduleForRole(other)} role={other} />;
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location }}
      />
    );
  }

  const role = getUserRole();
  if (roles && role && !roles.includes(role)) {
    if (role === 'publisher') return <ModuleRedirect module="publisher" />;
    return <Navigate to={panelPath(homePathFor(role))} replace />;
  }

  return <Outlet />;
}
