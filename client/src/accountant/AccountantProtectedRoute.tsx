import ModuleGuard from '../admin/ModuleGuard';

/** Buxgalter moduli: buxgalter va superadmin kira oladi (umumiy sessiya, `/login` asosiy domenda). */
export default function AccountantProtectedRoute() {
  return <ModuleGuard roles={['accountant', 'chief_accountant', 'superadmin']} />;
}
