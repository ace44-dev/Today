import ModuleGuard from '../admin/ModuleGuard';

/** Savol tuzuvchi moduli: savol tuzuvchi va superadmin kira oladi (umumiy sessiya). */
export default function AuthorProtectedRoute() {
  return <ModuleGuard roles={['author', 'superadmin']} />;
}
