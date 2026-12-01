
import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';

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
import ExaminerPanel from './admin/ExaminerPanel';
import TabletExamPage from './qabul/TabletExamPage';
import QabulProtectedRoute from './admin/QabulProtectedRoute';
import TeacherProtectedRoute from './admin/TeacherProtectedRoute';
import TeacherLayout from './teacher/TeacherLayout';
import TeacherDashboard from './teacher/TeacherDashboard';
import TeacherGroupPage from './teacher/TeacherGroupPage';
import TeacherStudentPage from './teacher/TeacherStudentPage';
import { sharedLoginHostname } from './services/subdomains';
import PublisherProtectedRoute from './publisher/PublisherProtectedRoute';
import PublisherShell from './publisher/components/PublisherShell';
import PublisherDashboard from './publisher/DashboardPage';
import PublisherOrders from './publisher/OrdersPage';
import PublisherBooks from './publisher/BooksPage';
import PublisherAccounts from './publisher/AccountsPage';
import PublisherReports from './publisher/ReportsPage';

function SharedLoginEntry() {
  const location = useLocation();
  const sharedHost = sharedLoginHostname(window.location.hostname);

  useEffect(() => {
    if (!sharedHost) return;

    const target = new URL('/login', window.location.href);
    target.hostname = sharedHost;
    const from = location.state?.from;
    const returnTo = from
      ? `${from.pathname ?? '/'}${from.search ?? ''}${from.hash ?? ''}`
      : new URLSearchParams(location.search).get('returnTo');
    if (returnTo) target.searchParams.set('returnTo', returnTo);
    if (window.location.hostname.toLowerCase().startsWith('publisher.')) {
      target.searchParams.set('returnModule', 'publisher');
    }
    window.location.replace(target.toString());
  }, [location, sharedHost]);

  return sharedHost
    ? <main className="grid min-h-screen place-items-center bg-[#f5f7f1] text-sm text-[#66746a]" aria-live="polite">Umumiy kirish sahifasiga yo‘naltirilmoqda…</main>
    : <AdminLogin />;
}

function LoginAliasRedirect() {
  const location = useLocation();
  return <Navigate to={{ pathname: '/login', search: location.search, hash: location.hash }} replace state={location.state} />;
}

export default function App() {
  const hostname = window.location.hostname.toLowerCase();
  const isAdminSubdomain = hostname.startsWith('admin.');
  const isQabulSubdomain = hostname.startsWith('qabul.');
  const isTeacherSubdomain = hostname.startsWith('teacher.');
  const isPublisherSubdomain = hostname.startsWith('publisher.');

  return (
    <BrowserRouter>
      <Routes>
        {isPublisherSubdomain ? (
          <>
            <Route path="/login" element={<SharedLoginEntry />} />
            <Route element={<PublisherProtectedRoute />}>
              <Route path="/" element={<PublisherShell />}>
                <Route index element={<PublisherDashboard />} />
                <Route path="orders" element={<PublisherOrders />} />
                <Route path="books" element={<PublisherBooks />} />
                <Route path="accounts" element={<PublisherAccounts />} />
                <Route path="reports" element={<PublisherReports />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : isQabulSubdomain ? (
          <>
            <Route path="/login" element={<SharedLoginEntry />} />
            <Route element={<QabulProtectedRoute />}>
              <Route path="/" element={<TabletExamPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : isTeacherSubdomain ? (
          <>
            <Route path="/login" element={<SharedLoginEntry />} />
            <Route element={<TeacherProtectedRoute />}>
              <Route path="/" element={<TeacherLayout />}>
                <Route index element={<TeacherDashboard />} />
                <Route path="groups/:groupId" element={<TeacherGroupPage />} />
                <Route path="students/:studentId" element={<TeacherStudentPage />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : isAdminSubdomain ? (
          <>
            <Route path="/login" element={<SharedLoginEntry />} />
            <Route element={<ProtectedRoute />}>
              <Route path="/" element={<AdminLayout />}>
                <Route index element={<AdminDashboard />} />
                <Route path="courses" element={<CoursesPage />} />
                <Route path="applications" element={<ApplicationsPage />} />
                <Route path="schedule" element={<SchedulePage />} />
                <Route path="teachers" element={<TeachersPage />} />
                <Route path="manager" element={<AdmissionsPage />} />
                <Route path="examiner" element={<ExaminerPanel />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : (
          <>
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<SharedLoginEntry />} />
            <Route path="/admin/login" element={<LoginAliasRedirect />} />
            <Route path="/qabul/login" element={<LoginAliasRedirect />} />
            <Route path="/teacher/login" element={<LoginAliasRedirect />} />
            <Route path="/publisher/login" element={<LoginAliasRedirect />} />
            <Route element={<QabulProtectedRoute />}>
              <Route path="/qabul" element={<TabletExamPage />} />
            </Route>
            <Route element={<TeacherProtectedRoute />}>
              <Route path="/teacher" element={<TeacherLayout />}>
                <Route index element={<TeacherDashboard />} />
                <Route path="groups/:groupId" element={<TeacherGroupPage />} />
                <Route path="students/:studentId" element={<TeacherStudentPage />} />
              </Route>
            </Route>
            <Route element={<ProtectedRoute />}>
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminDashboard />} />
                <Route path="courses" element={<CoursesPage />} />
                <Route path="applications" element={<ApplicationsPage />} />
                <Route path="schedule" element={<SchedulePage />} />
                <Route path="teachers" element={<TeachersPage />} />
                <Route path="manager" element={<AdmissionsPage />} />
                <Route path="examiner" element={<ExaminerPanel />} />
              </Route>
            </Route>
            <Route element={<PublisherProtectedRoute />}>
              <Route path="/publisher" element={<PublisherShell />}>
                <Route index element={<PublisherDashboard />} />
                <Route path="orders" element={<PublisherOrders />} />
                <Route path="books" element={<PublisherBooks />} />
                <Route path="accounts" element={<PublisherAccounts />} />
                <Route path="reports" element={<PublisherReports />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        )}
      </Routes>
    </BrowserRouter>
  );
}
