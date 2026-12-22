import ModuleGuard from '../admin/ModuleGuard';

/** HR moduli: HR xodimi va superadmin kira oladi (umumiy sessiya, `/login` asosiy domenda). */
export default function HrProtectedRoute() {
  return <ModuleGuard roles={['hr', 'superadmin']} />;
}
