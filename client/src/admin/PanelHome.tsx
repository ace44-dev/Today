import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { getUserRole, homePathFor } from '../services/auth';
import { panelPath } from '../services/subdomains';
import ModuleRedirect from './ModuleRedirect';

/** Panelning bosh sahifasi: admin uchun dashboard, boshqa rollar o'z bo'limiga o'tadi. */
export default function PanelHome({ dashboard }: { dashboard: ReactNode; base: string }) {
  const role = getUserRole();

  if (role === 'superadmin') return <>{dashboard}</>;

  if (role === 'publisher') return <ModuleRedirect module="publisher" />;

  if (role === 'manager' || role === 'head_manager' || role === 'head_teacher' || role === 'examiner') {
    return <Navigate to={panelPath(homePathFor(role))} replace />;
  }

  return <Navigate to="/login" replace />;
}
