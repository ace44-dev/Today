import ModuleGuard from '../admin/ModuleGuard';

/** Sotuv moduli: sotuv menejeri va superadmin kira oladi (umumiy sessiya, `/login` asosiy domenda). */
export default function SalesProtectedRoute() {
  return <ModuleGuard roles={['sales', 'superadmin']} />;
}
