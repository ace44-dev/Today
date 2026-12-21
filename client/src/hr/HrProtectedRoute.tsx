import ModuleGuard from '../admin/ModuleGuard';

/** HR moduli: HR xodimi, superadmin va imtihonchi (faqat baholash) kira oladi (umumiy sessiya, `/login` asosiy domenda). */
export default function HrProtectedRoute() {
  return <ModuleGuard roles={['hr', 'superadmin', 'examiner']} />;
}
