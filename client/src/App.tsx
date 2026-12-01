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
import StudentsPage from './admin/StudentsPage';
import RegisterStudentPage from './admin/RegisterStudentPage';
import ExamPage from './admin/ExamPage';
import ExamRunPage from './admin/ExamRunPage';
import GroupsPage from './admin/GroupsPage';
import UsersPage from './admin/UsersPage';
import BooksPage from './admin/BooksPage';
import BookOrdersPage from './admin/BookOrdersPage';
import RoomsPage from './admin/RoomsPage';
import FinancePage from './admin/FinancePage';
import ReportsPage from './admin/ReportsPage';
import SettingsPage from './admin/SettingsPage';
import QuestionsPage from './admin/QuestionsPage';
import PanelHome from './admin/PanelHome';

/**
 * Boshqaruv paneli marshrutlari. `base` — asosiy saytda "/admin", admin./qabul.
 * subdomenlarida bo'sh. Har bir bo'lim faqat o'z rollariga ochiq.
 */
function panelRoutes(base: string) {
  const root = base || '/';

  return (
    <>
      {/* To'liq ekranli ish oynalari (menyusiz) */}
      <Route element={<ProtectedRoute roles={['admin', 'manager']} />}>
        <Route path={`${base}/students/new`} element={<RegisterStudentPage />} />
      </Route>
      <Route element={<ProtectedRoute roles={['admin', 'examiner']} />}>
        <Route path={`${base}/exam/:id`} element={<ExamRunPage />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route path={root} element={<AdminLayout />}>
          <Route index element={<PanelHome dashboard={<AdminDashboard />} base={base} />} />

          <Route element={<ProtectedRoute roles={['admin', 'manager']} />}>
            <Route path="students" element={<StudentsPage />} />
            <Route path="groups" element={<GroupsPage />} />
            <Route path="books" element={<BooksPage />} />
            <Route path="rooms" element={<RoomsPage />} />
            <Route path="finance" element={<FinancePage />} />
          </Route>

          <Route element={<ProtectedRoute roles={['admin', 'manager', 'typography']} />}>
            <Route path="book-orders" element={<BookOrdersPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={['admin', 'examiner']} />}>
            <Route path="exam" element={<ExamPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={['admin']} />}>
            <Route path="users" element={<UsersPage />} />
            <Route path="courses" element={<CoursesPage />} />
            <Route path="applications" element={<ApplicationsPage />} />
            <Route path="schedule" element={<SchedulePage />} />
            <Route path="teachers" element={<TeachersPage />} />
            <Route path="questions" element={<QuestionsPage />} />
            <Route path="reports" element={<ReportsPage />} />
          </Route>

          <Route path="settings" element={<SettingsPage />} />
        </Route>
      </Route>
    </>
  );
}

export default function App() {
  const hostname = window.location.hostname.toLowerCase();
  const isPanelSubdomain = hostname.startsWith('admin.') || hostname.startsWith('qabul.');

  return (
    <BrowserRouter>
      <Routes>
        {isPanelSubdomain ? (
          <>
            <Route path="/login" element={<AdminLogin />} />
            {panelRoutes('')}
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : (
          <>
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<AdminLogin />} />
            <Route path="/admin/login" element={<Navigate to="/login" replace />} />
            <Route path="/qabul/login" element={<Navigate to="/login" replace />} />
            <Route path="/qabul" element={<Navigate to="/admin/students" replace />} />
            {panelRoutes('/admin')}
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        )}
      </Routes>
    </BrowserRouter>
  );
}
