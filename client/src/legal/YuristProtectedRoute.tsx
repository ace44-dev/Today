import ModuleGuard from '../admin/ModuleGuard';

/** Yuridik modul: yurist, superadmin va menejer kira oladi (umumiy sessiya, `/login` asosiy domenda). */
export default function YuristProtectedRoute() {
  return <ModuleGuard roles={['yurist', 'superadmin', 'manager']} />;
}
