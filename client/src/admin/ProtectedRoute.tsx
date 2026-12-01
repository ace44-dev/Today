
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { isAdminLoggedIn } from '../services/auth';
import { getQabulToken } from '../services/qabulAuth';

export default function ProtectedRoute() {
  const location = useLocation();

  const isOperationsPage = /(?:^|\/)(manager|examiner)\/?$/.test(location.pathname);
  if (!isAdminLoggedIn() && !(isOperationsPage && getQabulToken())) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location }}
      />
    );
  }

  return <Outlet />;
}
