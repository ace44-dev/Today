import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { getQabulToken } from '../services/qabulAuth';
import { isAdminLoggedIn } from '../services/auth';

export default function QabulProtectedRoute() {
  const location = useLocation();
  return getQabulToken() || isAdminLoggedIn()
    ? <Outlet />
    : <Navigate to="/login" replace state={{ from: location }} />;
}
