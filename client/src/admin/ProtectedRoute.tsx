
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { isAdminLoggedIn } from '../services/auth';

export default function ProtectedRoute() {
  const location = useLocation();

  if (!isAdminLoggedIn()) {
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
