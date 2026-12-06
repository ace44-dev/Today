import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { getAdminToken, getUserRole } from '../services/auth';

/** Yuridik modul: yurist, administrator va menejer kira oladi (umumiy sessiya, `/login` asosiy domenda). */
export default function YuristProtectedRoute() {
  const location = useLocation();
  const role = getUserRole();
  if (!getAdminToken() || (role !== 'yurist' && role !== 'superadmin' && role !== 'manager')) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return <Outlet />;
}
