import ModuleGuard from '../admin/ModuleGuard';

/** Loyihalar moduli: loyihalar menejeri va superadmin kira oladi (umumiy sessiya, `/login` asosiy domenda). */
export default function ProjectsProtectedRoute() {
  return <ModuleGuard roles={['project_manager', 'superadmin']} />;
}
