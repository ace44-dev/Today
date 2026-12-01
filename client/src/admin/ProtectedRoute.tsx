import { Navigate, Outlet, useLocation } from 'react-router-dom';
import {
  getUserRole,
  homePathFor,
  isStaffLoggedIn,
  type AppRole,
} from '../services/auth';
import { panelPath } from '../services/subdomains';

/** Kirmagan bo'lsa loginga, roli mos kelmasa o'z bosh sahifasiga yuboradi. */
export default function ProtectedRoute({ roles }: { roles?: AppRole[] }) {
  const location = useLocation();

  if (!isStaffLoggedIn()) {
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
    return <Navigate to={panelPath(homePathFor(role))} replace />;
  }

  return <Outlet />;
}
