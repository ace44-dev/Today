import ModuleGuard from '../admin/ModuleGuard';

/** Support teacher moduli: support teacher va superadmin kira oladi (umumiy sessiya, `/login` asosiy domenda). */
export default function SupportProtectedRoute() {
  return <ModuleGuard roles={['support_teacher', 'superadmin']} />;
}
