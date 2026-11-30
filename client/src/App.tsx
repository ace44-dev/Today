
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';

import HomePage from './HomePage';

import AdminLogin from './admin/admin/AdminLogin';
import ProtectedRoute from './admin/ProtectedRoute';

import AdminLayout from './admin/AdminLayout';
import AdminDashboard from './admin/AdminDashboard';
import CoursesPage from './admin/CoursesPage';
import ApplicationsPage from './admin/ApplicationsPage';
import SchedulePage from './admin/SchedulePage';
import TeachersPage from './admin/TeachersPage';
import AdmissionsPage from './admin/AdmissionsPage';
import QabulProtectedRoute from './admin/QabulProtectedRoute';

export default function App() {
  const hostname = window.location.hostname.toLowerCase();
  const isAdminSubdomain = hostname.startsWith('admin.');
  const isQabulSubdomain = hostname.startsWith('qabul.');

  return (
    <BrowserRouter>
      <Routes>
        {isQabulSubdomain ? (
          <>
            <Route path="/login" element={<AdminLogin />} />
            <Route element={<QabulProtectedRoute />}>
              <Route path="/" element={<AdmissionsPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : isAdminSubdomain ? (
          <>
            <Route path="/login" element={<AdminLogin />} />
            <Route element={<ProtectedRoute />}>
              <Route path="/" element={<AdminLayout />}>
                <Route index element={<AdminDashboard />} />
                <Route path="courses" element={<CoursesPage />} />
                <Route path="applications" element={<ApplicationsPage />} />
                <Route path="schedule" element={<SchedulePage />} />
                <Route path="teachers" element={<TeachersPage />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : (
          <>
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<AdminLogin />} />
            <Route path="/admin/login" element={<Navigate to="/login" replace />} />
            <Route path="/qabul/login" element={<Navigate to="/login" replace />} />
            <Route element={<QabulProtectedRoute />}>
              <Route path="/qabul" element={<AdmissionsPage />} />
            </Route>
            <Route element={<ProtectedRoute />}>
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminDashboard />} />
                <Route path="courses" element={<CoursesPage />} />
                <Route path="applications" element={<ApplicationsPage />} />
                <Route path="schedule" element={<SchedulePage />} />
                <Route path="teachers" element={<TeachersPage />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        )}
      </Routes>
    </BrowserRouter>
  );
}
