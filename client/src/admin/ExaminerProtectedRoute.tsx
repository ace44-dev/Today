import ModuleGuard from './ModuleGuard';

export default function ExaminerProtectedRoute() {
  return <ModuleGuard roles={['examiner', 'superadmin']} />;
}
