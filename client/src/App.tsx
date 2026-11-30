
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

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public sahifalar */}
        <Route path="/" element={<HomePage />} />

        {/* Admin login */}
        <Route path="/admin/login" element={<AdminLogin />} />

        {/* Himoyalangan admin sahifalari */}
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
      </Routes>
    </BrowserRouter>
  );
}
