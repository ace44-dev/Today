import { Navigate, Outlet, useLocation } from 'react-router-dom';

import { isExaminerLoggedIn } from '../services/auth';

export default function ExaminerProtectedRoute() {
  const location = useLocation();
  return isExaminerLoggedIn()
    ? <Outlet />
    : <Navigate to="/login" replace state={{ from: location }} />;
}
