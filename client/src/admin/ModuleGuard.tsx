import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { getAdminToken, getUserRole, type AppRole } from '../services/auth';
import { moduleForRole } from '../services/subdomains';
import ModuleRedirect from './ModuleRedirect';

/**
 * Modul himoyasi. Kirmagan bo'lsa — loginga; kirgan, lekin roli bu modulga mos kelmasa —
 * rolning o'z moduliga (aks holda login sahifasi bilan aylanib qolardi).
 */
export default function ModuleGuard({ roles }: { roles: AppRole[] }) {
  const location = useLocation();
  const role = getUserRole();

  if (!getAdminToken() || !role) return <Navigate to="/login" replace state={{ from: location }} />;
  if (!roles.includes(role)) return <ModuleRedirect module={moduleForRole(role)} role={role} />;
  return <Outlet />;
}
