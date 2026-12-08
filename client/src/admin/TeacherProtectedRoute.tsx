import ModuleGuard from './ModuleGuard';

export default function TeacherProtectedRoute() {
  return <ModuleGuard roles={['teacher']} />;
}
