import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { isTeacherLoggedIn } from '../services/auth';

export default function TeacherProtectedRoute() {
  const location = useLocation();
  if (!isTeacherLoggedIn()) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return <Outlet />;
}
