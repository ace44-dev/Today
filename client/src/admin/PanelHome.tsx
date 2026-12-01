import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { getUserRole, homePathFor } from '../services/auth';
import { panelPath } from '../services/subdomains';

/** Panelning bosh sahifasi: admin uchun dashboard, boshqa rollar o'z bo'limiga o'tadi. */
export default function PanelHome({ dashboard }: { dashboard: ReactNode; base: string }) {
  const role = getUserRole();

  if (role === 'admin') return <>{dashboard}</>;

  if (role === 'manager' || role === 'examiner' || role === 'typography') {
    return <Navigate to={panelPath(homePathFor(role))} replace />;
  }

  return <Navigate to="/login" replace />;
}
