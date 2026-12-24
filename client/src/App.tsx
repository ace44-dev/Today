import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';

import HomePage from './HomePage';

import AdminLogin from './admin/admin/AdminLogin';
import { getUserRole, peekSignedOutFlag } from './services/auth';
import ProtectedRoute from './admin/ProtectedRoute';
import KpiPage from './admin/KpiPage';

import PanelShell from './admin/PanelShell';
import ProfilePage from './components/ProfilePage';
import AdminDashboard from './admin/AdminDashboard';
import CoursesPage from './admin/CoursesPage';
import ApplicationsPage from './admin/ApplicationsPage';
import SchedulePage from './admin/SchedulePage';
import TeachersPage from './admin/TeachersPage';
import StudentsPage from './admin/StudentsPage';
import StudentsImportPage from './admin/StudentsImportPage';
import DealsPage from './admin/DealsPage';
import CoursePlansAdminPage from './course-plans/CoursePlansAdminPage';
import CoursePlansPage from './course-plans/CoursePlansPage';
import StudentProfilePage from './admin/StudentProfilePage';
import TransfersPage from './admin/TransfersPage';
import FilialRail from './components/FilialRail';
import RegisterStudentPage from './admin/RegisterStudentPage';
import ExaminerPanel, { ExamResultsPage, ExamTabletsPage } from './admin/ExaminerPanel';
import ExamEventPage from './admin/ExamEventPage';
import ExamEventsPage from './admin/ExamEventsPage';
import GroupsPage from './admin/GroupsPage';
import UsersPage from './admin/UsersPage';
import SalariesPage from './admin/SalariesPage';
import FinesPage from './admin/FinesPage';
import EmployeesImportPage from './admin/EmployeesImportPage';
import HrAttendancePage from './admin/HrAttendancePage';
import HrGradingPage from './admin/HrGrading';
import HrDashboardPage from './admin/HrDashboardPage';
import HrTestsPage from './admin/HrTestsPage';
import { StaffExamEditorPage, StaffExamsPage } from './hr/StaffExams';
import HrTestEditorPage from './admin/HrTestEditorPage';
import HrLeavesPage from './admin/HrLeavesPage';
import HrResultsPage from './admin/HrExamResults';
import HrPayrollPage from './admin/HrPayrollPage';
import HrPeoplePage from './admin/HrPeoplePage';
import EmployeeProfilePage from './admin/EmployeeProfilePage';
import VacancyPage from './vacancy/VacancyPage';
import StaffExamKiosk from './hr/StaffExamKiosk';
import HrSettingsPage from './admin/HrSettingsPage';
import HrGuidesPage from './admin/HrGuidesPage';
import BooksPage from './admin/BooksPage';
import SitePage from './admin/SitePage';
import BookOrdersPage from './admin/BookOrdersPage';
import RoomsPage from './admin/RoomsPage';
import ShopPage from './admin/ShopPage';
import FinancePage from './admin/FinancePage';
import RetentionPage from './admin/RetentionPage';
import AccountantProtectedRoute from './accountant/AccountantProtectedRoute';
import AccountantShell from './accountant/AccountantShell';
import AccountantDashboard from './accountant/AccountantDashboard';
import CashPage from './accountant/CashPage';
import PayoutsPage from './accountant/PayoutsPage';
import HrProtectedRoute from './hr/HrProtectedRoute';
import HrShell from './hr/HrShell';
import SupportProtectedRoute from './support/SupportProtectedRoute';
import SupportShell from './support/SupportShell';
import SalesProtectedRoute from './sales/SalesProtectedRoute';
import SalesShell from './sales/SalesShell';
import LeadsPage from './sales/LeadsPage';
import CampaignsPage from './sales/CampaignsPage';
import CourseLeadPage from './sales/CourseLeadPage';
import SupportEarningsPage from './support/SupportEarningsPage';
import MakeupsPage from './makeups/MakeupsPage';
import AnalyticsPage from './admin/AnalyticsPage';
import SettingsPage from './admin/SettingsPage';
import ListsPage from './admin/ListsPage';
import TasksPage from './admin/TasksPage';
import AttendancePage from './admin/AttendancePage';
import AuthorShell from './author/AuthorShell';
import AuthorProtectedRoute from './author/AuthorProtectedRoute';
import SubjectsPage from './author/SubjectsPage';
import AuthorDashboard from './author/AuthorDashboard';
import PlacementBankPage from './author/PlacementBankPage';
import PsychQuestionsPage from './author/PsychQuestionsPage'
import PapersPage from './author/PapersPage';
import PaperEditorPage from './author/PaperEditorPage';
import PanelHome from './admin/PanelHome';
import TeacherProtectedRoute from './admin/TeacherProtectedRoute';
import TeacherLayout from './teacher/TeacherLayout';
import TeacherTodayPage from './teacher/TeacherTodayPage';
import TeacherTasksPage from './teacher/TeacherTasksPage';
import TeacherGroupPage from './teacher/TeacherGroupPage';
import TeacherStudentPage from './teacher/TeacherStudentPage';
import TeacherResultsPage from './teacher/TeacherResultsPage';
import TicketsPage from './components/TicketsPage';
import KpiReviewPage from './admin/KpiReviewPage';
import TeacherEndedGroupsPage from './teacher/TeacherEndedGroupsPage';
import EndedGroupsPage from './admin/EndedGroupsPage';
import TeacherRetakesPage from './teacher/TeacherRetakesPage';
import TeacherKpiPage from './teacher/TeacherKpiPage';
import ResultsReviewPage from './admin/ResultsReviewPage';
import TeacherEventsPage from './teacher/TeacherEventsPage';
import TeacherProfilePage from './teacher/TeacherProfilePage';
import MessagesInboxPage from './admin/MessagesInboxPage';
import LegalCasesPage from './admin/LegalCasesPage';
import YuristProtectedRoute from './legal/YuristProtectedRoute';
import YuristShell from './legal/YuristShell';
import LegalDashboardPage from './legal/LegalDashboardPage';
import LegalDebtorsPage from './legal/LegalDebtorsPage';
import EventsManagePage from './admin/EventsManagePage';
import TeacherGroupsPage from './teacher/TeacherGroupsPage';
import TeacherGroupPicker from './teacher/TeacherGroupPicker';
import TeacherSchedulePage from './teacher/TeacherSchedulePage';
import ExaminerProtectedRoute from './admin/ExaminerProtectedRoute';
import ExaminerLayout from './examiner/ExaminerLayout';
import { isPanelHost, sharedLoginHostname } from './services/subdomains';
import PublisherProtectedRoute from './publisher/PublisherProtectedRoute';
import PublisherShell from './publisher/components/PublisherShell';
import PublisherDashboard from './publisher/DashboardPage';
import PublisherPrintOrders from './publisher/PrintOrdersPage';
import PublisherBooks from './publisher/BooksPage';
import PublisherAccounts from './publisher/AccountsPage';
import TelegramTeacherApp from './telegram/TelegramTeacherApp';
import TelegramEntry from './telegram/TelegramEntry';
import TelegramHrApp from './telegram/hr/TelegramHrApp';
import StudentApp from './student/StudentApp';
import PortalShell from './bookflow/PortalShell';
import BookflowProtectedRoute from './bookflow/BookflowProtectedRoute';
import BranchDashboard from './bookflow/branch/BranchDashboard';
import BranchRequests from './bookflow/branch/BranchRequests';
import BranchStock from './bookflow/branch/BranchStock';
import BranchPayments from './bookflow/branch/BranchPayments';
import BranchSales from './bookflow/branch/BranchSales';
import WarehouseDashboard from './bookflow/warehouse/WarehouseDashboard';
import WarehouseRequests from './bookflow/warehouse/WarehouseRequests';
import WarehouseStock from './bookflow/warehouse/WarehouseStock';
import WarehousePrintOrders from './bookflow/warehouse/WarehousePrintOrders';
import WarehousePayments from './bookflow/warehouse/WarehousePayments';
import WarehouseSupplier from './bookflow/warehouse/WarehouseSupplier';
import TabletPage, { TabletPicker } from './qabul/TabletPage';
import TabletProtectedRoute from './qabul/TabletProtectedRoute';

function SharedLoginEntry() {
  const location = useLocation();
  const sharedHost = sharedLoginHostname(window.location.hostname);

  useEffect(() => {
    if (!sharedHost) return;

    const target = new URL('/login', window.location.href);
    target.hostname = sharedHost;
    const afterSignOut = peekSignedOutFlag();
    const from = afterSignOut ? undefined : location.state?.from;
    const returnTo = from
      ? `${from.pathname ?? '/'}${from.search ?? ''}${from.hash ?? ''}`
      : afterSignOut ? null : new URLSearchParams(location.search).get('returnTo');
    if (returnTo) target.searchParams.set('returnTo', returnTo);
    if (afterSignOut) target.searchParams.set('signedOut', '1');
    const moduleHost = window.location.hostname.toLowerCase().match(/^(publisher|examiner|warehouse|branch|yurist|accountant|hr|support|author|sotuv)\./);
    if (moduleHost && !afterSignOut) target.searchParams.set('returnModule', moduleHost[1]);
    window.location.replace(target.toString());
  }, [location, sharedHost]);

  return sharedHost
    ? <main className="grid min-h-screen place-items-center bg-[#f5f7f1] text-sm text-[#66746a]" aria-live="polite">Umumiy kiriş sahifasiga yönaltirilmoqda…</main>
    : <AdminLogin />;
}

function LoginAliasRedirect() {
  const location = useLocation();
  return <Navigate to={{ pathname: '/login', search: location.search, hash: location.hash }} replace state={location.state} />;
}

/**
 * Admin paneli marshrutlari. `base` — asosiy saytda "/admin", admin.
 * subdomenida bo'sh. Har bir bo'lim faqat o'z rollariga ochiq.
 */
function panelRoutes(base: string) {
  const root = base || '/';

  return (
    <>
      <Route element={<ProtectedRoute />}>
        <Route path={root} element={<PanelShell />}>
          <Route index element={<PanelHome dashboard={<AdminDashboard />} base={base} />} />
          <Route path="tickets" element={<TicketsPage />} />
          <Route path="kpi-review" element={<KpiReviewPage />} />

          <Route element={<ProtectedRoute roles={['superadmin', 'manager', 'head_manager', 'head_teacher', 'examiner']} />}>
            <Route path="course-plans" element={<CoursePlansAdminPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={['superadmin', 'manager', 'head_manager', 'head_teacher']} />}>
            <Route path="groups" element={<GroupsPage />} />
            <Route path="rooms" element={<RoomsPage />} />
            <Route path="attendance" element={<AttendancePage />} />
            <Route path="results" element={<ResultsReviewPage />} />
            <Route path="ended-groups" element={<EndedGroupsPage />} />
            <Route path="events" element={<EventsManagePage />} />
            <Route path="makeups" element={<MakeupsPage mode="manage" />} />
          </Route>

          <Route element={<ProtectedRoute roles={['superadmin', 'manager', 'head_manager']} />}>
            <Route path="students" element={<StudentsPage />} />
            <Route path="roster" element={<StudentsPage mode="enrolled" />} />
            <Route path="untested" element={<StudentsPage mode="untested" />} />
            <Route path="deals" element={<DealsPage mode="manager" />} />
            <Route path="students/import" element={<StudentsImportPage />} />
            <Route path="students/new" element={<RegisterStudentPage />} />
            <Route path="students/:id/edit" element={<RegisterStudentPage />} />
            <Route path="students/:id" element={<StudentProfilePage />} />
            <Route path="transfers" element={<TransfersPage />} />
            <Route path="shop" element={<ShopPage />} />
            <Route path="finance" element={<FinancePage />} />
            <Route path="staff-attendance" element={<HrAttendancePage readOnly />} />
            <Route path="staff-leaves" element={<HrLeavesPage manager />} />
            <Route path="attendance-desk" element={<Navigate to={`${base}/attendance`} replace />} />
          </Route>

          <Route element={<ProtectedRoute roles={['superadmin', 'examiner']} />}>
            <Route path="exam" element={<ExaminerPanel />} />
            <Route path="exam/events" element={<ExamEventsPage />} />
            <Route path="exam/events/:id" element={<ExamEventPage />} />
            <Route path="exam/tablets" element={<ExamTabletsPage />} />
            <Route path="exam/results" element={<ExamResultsPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={['superadmin', 'manager', 'head_manager']} />}>
            <Route path="messages" element={<MessagesInboxPage />} />
            <Route path="retention" element={<RetentionPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={['superadmin']} />}>
            <Route path="books" element={<BooksPage />} />
            <Route path="book-orders" element={<BookOrdersPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={['superadmin']} />}>
            <Route path="users" element={<UsersPage />} />
            <Route path="salaries" element={<SalariesPage />} />
            <Route path="cash" element={<CashPage />} />
            <Route path="payouts" element={<PayoutsPage />} />
            <Route path="expenses" element={<FinancePage only="expenses" />} />
            <Route path="fines" element={<FinesPage />} />
            <Route path="courses" element={<CoursesPage />} />
            <Route path="applications" element={<ApplicationsPage />} />
            <Route path="schedule" element={<SchedulePage />} />
            <Route path="teachers" element={<TeachersPage />} />
            <Route path="site" element={<SitePage />} />
            <Route path="reports" element={<Navigate to={`${base}/analytics`} replace />} />
            <Route path="analytics" element={<AnalyticsPage />} />
            <Route path="kpi" element={<KpiPage />} />
          </Route>

          <Route path="tasks" element={<TasksPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="lists" element={<ListsPage />} />
          <Route path="settings" element={<SettingsPage />} />

          {/* Eski manzillar */}
          <Route path="manager" element={<Navigate to={`${base}/students`} replace />} />
          <Route path="examiner" element={<Navigate to={`${base}/exam`} replace />} />
        </Route>
      </Route>
    </>
  );
}

/** Yuridik modul: `yurist.` subdomenida ildizdan, asosiy saytda `/yurist` ostida. */
function yuristRoutes(prefix: string) {
  return (
    <Route element={<YuristProtectedRoute />}>
      <Route path={prefix || '/'} element={<YuristShell />}>
        <Route index element={<LegalDashboardPage />} />
        <Route path="tickets" element={<TicketsPage />} />
        <Route path="cases" element={<LegalCasesPage />} />
        <Route path="debtors" element={<LegalDebtorsPage />} />
        <Route path="profile" element={<ProfilePage />} />
      </Route>
    </Route>
  );
}

/** HR moduli: `hr.` subdomenida ildizdan, asosiy saytda `/hr` ostida. */
function hrRoutes(prefix: string) {
  return (
    <Route element={<HrProtectedRoute />}>
      <Route path={prefix || '/'} element={<HrShell />}>
        <Route index element={<Navigate to={getUserRole() === 'examiner' ? 'tests' : 'dashboard'} replace />} />
        <Route path="tickets" element={<TicketsPage />} />
        <Route path="kpi-review" element={<KpiReviewPage />} />
        <Route path="dashboard" element={<HrDashboardPage />} />
        <Route path="grading" element={<HrGradingPage />} />
        <Route path="employees" element={<HrPeoplePage />} />
        <Route path="employees/import" element={<EmployeesImportPage />} />
        <Route path="employees/:id" element={<EmployeeProfilePage />} />
        <Route path="attendance" element={<HrAttendancePage />} />
        <Route path="applications" element={<Navigate to={`${prefix}/employees?view=applications`} replace />} />
        <Route path="leaves" element={<HrLeavesPage />} />
        <Route path="payroll" element={<HrPayrollPage />} />
        <Route path="results" element={<HrResultsPage />} />
        <Route path="exams" element={<StaffExamsPage />} />
        <Route path="exams/:slug" element={<StaffExamsPage />} />
        <Route path="exams/:slug/:id" element={<StaffExamEditorPage />} />
        <Route path="tests" element={<HrTestsPage />} />
        <Route path="tests/:id" element={<HrTestEditorPage />} />
        <Route path="guides" element={<HrGuidesPage />} />
        <Route path="settings" element={<HrSettingsPage />} />
        <Route path="profile" element={<ProfilePage />} />
      </Route>
    </Route>
  );
}

/** Buxgalter moduli: `accountant.` subdomenida ildizdan, asosiy saytda `/accountant` ostida. */
function accountantRoutes(prefix: string) {
  return (
    <Route element={<AccountantProtectedRoute />}>
      <Route path={prefix || '/'} element={<AccountantShell />}>
        <Route index element={<AccountantDashboard />} />
        <Route path="tickets" element={<TicketsPage />} />
        <Route path="kpi-review" element={<KpiReviewPage />} />
        <Route path="deals" element={<DealsPage mode="accountant" />} />
        <Route path="finance" element={<FinancePage />} />
        <Route path="cash" element={<CashPage />} />
        <Route path="payouts" element={<PayoutsPage />} />
        <Route path="lists" element={<ListsPage />} />
        <Route path="profile" element={<ProfilePage />} />
      </Route>
    </Route>
  );
}

/** Support teacher moduli: `support.` subdomenida ildizdan, asosiy saytda `/support` ostida. */
function supportRoutes(prefix: string) {
  return (
    <Route element={<SupportProtectedRoute />}>
      <Route path={prefix || '/'} element={<SupportShell />}>
        <Route index element={<MakeupsPage mode="support" />} />
        <Route path="tickets" element={<TicketsPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="earnings" element={<SupportEarningsPage />} />
      </Route>
    </Route>
  );
}

/** Sotuv moduli: `sotuv.` subdomenida ildizdan, asosiy saytda `/sotuv` ostida. */
function salesRoutes(prefix: string) {
  return (
    <Route element={<SalesProtectedRoute />}>
      <Route path={prefix || '/'} element={<SalesShell />}>
        <Route index element={<LeadsPage />} />
        <Route path="campaigns" element={<CampaignsPage />} />
        <Route path="tickets" element={<TicketsPage />} />
        <Route path="profile" element={<ProfilePage />} />
      </Route>
    </Route>
  );
}

/** Savol tuzuvchi moduli: `author.` subdomenida ildizdan, asosiy saytda `/author` ostida. */
function authorRoutes(prefix: string) {
  return (
    <Route element={<AuthorProtectedRoute />}>
      <Route path={prefix || '/'} element={<AuthorShell />}>
        <Route index element={<AuthorDashboard />} />
        <Route path="tickets" element={<TicketsPage />} />
        <Route path="placement" element={<PlacementBankPage />} />
        <Route path="psych" element={<PsychQuestionsPage />} />
        <Route path="subjects" element={<SubjectsPage />} />
        <Route path="exams" element={<PapersPage />} />
        <Route path="exams/:slug" element={<PapersPage />} />
        <Route path="exams/:slug/:id" element={<PaperEditorPage />} />
        <Route path="papers" element={<PapersPage />} />
        <Route path="papers/:id" element={<PaperEditorPage />} />
        <Route path="course-plans" element={<CoursePlansPage />} />
        <Route path="profile" element={<ProfilePage />} />
      </Route>
    </Route>
  );
}

/** Filial va ombor modullari: bir xil sahifalar subdomenda ildizdan, asosiy saytda `/branch`, `/warehouse` ostida. */
function bookflowRoutes(variant: 'branch' | 'warehouse', prefix: string) {
  const path = (sub: string) => `${prefix}${sub}` || '/';
  return (
    <Route element={<BookflowProtectedRoute role={variant} />}>
      <Route path={path('')} element={<PortalShell variant={variant} />}>
        {variant === 'branch' ? (
          <>
            <Route index element={<BranchDashboard />} />
            <Route path="requests" element={<BranchRequests />} />
            <Route path="stock" element={<BranchStock />} />
            <Route path="sales" element={<BranchSales />} />
            <Route path="payments" element={<BranchPayments />} />
            <Route path="tasks" element={<TasksPage />} />
            <Route path="tickets" element={<TicketsPage />} />
            <Route path="profile" element={<ProfilePage />} />
          </>
        ) : (
          <>
            <Route index element={<WarehouseDashboard />} />
            <Route path="requests" element={<WarehouseRequests />} />
            <Route path="stock" element={<WarehouseStock />} />
            <Route path="print-orders" element={<WarehousePrintOrders />} />
            <Route path="payments" element={<WarehousePayments />} />
            <Route path="supplier" element={<WarehouseSupplier />} />
            <Route path="tasks" element={<TasksPage />} />
            <Route path="tickets" element={<TicketsPage />} />
            <Route path="profile" element={<ProfilePage />} />
          </>
        )}
      </Route>
    </Route>
  );
}

/** Planshetning o'z paneli: `tablet` roli (yoki admin) bilan kiriladi. Kutish rejimida turadi, examiner boshlaganda test o'zi ochiladi. */
function tabletRoutes(prefix: string) {
  return (
    <Route element={<TabletProtectedRoute />}>
      <Route path={`${prefix}/tablet`} element={<TabletPicker />} />
      <Route path={`${prefix}/tablet/:n`} element={<TabletPage />} />
    </Route>
  );
}

/** `qabul.` subdomeni planshet paneli (`/tablet/:n`); boshqa manzillar admin kabinetidagi "Imtihon" sahifasiga o'tadi. */
function QabulToAdminRedirect() {
  useEffect(() => {
    const { protocol, hostname, port } = window.location;
    window.location.replace(`${protocol}//${hostname.replace(/^qabul\./, 'superadmin.')}${port ? `:${port}` : ''}/exam`);
  }, []);
  return null;
}

export default function App() {
  const hostname = window.location.hostname.toLowerCase();
  const isAdminSubdomain = isPanelHost(hostname);
  const isQabulSubdomain = hostname.startsWith('qabul.');
  const isTeacherSubdomain = hostname.startsWith('teacher.');
  const isPublisherSubdomain = hostname.startsWith('publisher.');
  const isExaminerSubdomain = hostname.startsWith('examiner.');
  const isWarehouseSubdomain = hostname.startsWith('warehouse.');
  const isBranchSubdomain = hostname.startsWith('branch.');
  const isYuristSubdomain = hostname.startsWith('yurist.');
  const isAccountantSubdomain = hostname.startsWith('accountant.');
  const isHrSubdomain = hostname.startsWith('hr.');
  const isSupportSubdomain = hostname.startsWith('support.');
  const isSalesSubdomain = hostname.startsWith('sotuv.');
  const isAuthorSubdomain = hostname.startsWith('author.');

  return (
    <BrowserRouter>
      <FilialRail />
      <Routes>
        <Route path="/telegram" element={<TelegramEntry />} />
        <Route path="/telegram/teacher" element={<TelegramTeacherApp />} />
        <Route path="/telegram/hr" element={<TelegramHrApp />} />
        <Route path="/vakansiya" element={<VacancyPage />} />
        <Route path="/xodim-imtihon" element={<StaffExamKiosk />} />
        <Route path="/telegram/student" element={<StudentApp />} />
        {isPublisherSubdomain ? (
          <>
            <Route path="/login" element={<SharedLoginEntry />} />
            <Route element={<PublisherProtectedRoute />}>
              <Route path="/" element={<PublisherShell />}>
                <Route index element={<PublisherDashboard />} />
                <Route path="print-orders" element={<PublisherPrintOrders />} />
                <Route path="books" element={<PublisherBooks />} />
                <Route path="accounts" element={<PublisherAccounts />} />
                <Route path="tasks" element={<TasksPage />} />
                <Route path="profile" element={<ProfilePage />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : isYuristSubdomain ? (
          <>
            <Route path="/login" element={<SharedLoginEntry />} />
            {yuristRoutes('')}
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : isHrSubdomain ? (
          <>
            <Route path="/login" element={<SharedLoginEntry />} />
            {hrRoutes('')}
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : isAccountantSubdomain ? (
          <>
            <Route path="/login" element={<SharedLoginEntry />} />
            {accountantRoutes('')}
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : isSupportSubdomain ? (
          <>
            <Route path="/login" element={<SharedLoginEntry />} />
            {supportRoutes('')}
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : isSalesSubdomain ? (
          <>
            <Route path="/login" element={<SharedLoginEntry />} />
            {salesRoutes('')}
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : isAuthorSubdomain ? (
          <>
            <Route path="/login" element={<SharedLoginEntry />} />
            {authorRoutes('')}
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : isWarehouseSubdomain ? (
          <>
            <Route path="/login" element={<SharedLoginEntry />} />
            {bookflowRoutes('warehouse', '')}
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : isBranchSubdomain ? (
          <>
            <Route path="/login" element={<SharedLoginEntry />} />
            {bookflowRoutes('branch', '')}
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : isExaminerSubdomain ? (
          <>
            <Route path="/login" element={<SharedLoginEntry />} />
            {/* Imtihonchi paneli: admin paneli qobig'ida (Bugungi imtihonlar, Imtihon tayinlash, Planshetlar, Natijalar) */}
            {panelRoutes('')}
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : isQabulSubdomain ? (
          <>
            {/* Planshet paneli; imtihonni examiner admin kabinetidagi "Imtihon" sahifasidan boshlaydi */}
            <Route path="/login" element={<SharedLoginEntry />} />
            {tabletRoutes('')}
            <Route path="/" element={<Navigate to="/tablet" replace />} />
            <Route path="*" element={<QabulToAdminRedirect />} />
          </>
        ) : isTeacherSubdomain ? (
          <>
            <Route path="/login" element={<SharedLoginEntry />} />
            <Route element={<TeacherProtectedRoute />}>
              <Route path="/" element={<TeacherLayout />}>
                <Route index element={<Navigate to="today" replace />} />
                <Route path="tickets" element={<TicketsPage />} />
                <Route path="today" element={<TeacherTodayPage />} />
                <Route path="schedule" element={<TeacherSchedulePage />} />
                <Route path="tasks" element={<TeacherTasksPage />} />
                <Route path="groups" element={<TeacherGroupsPage />} />
                <Route path="groups/:groupId" element={<TeacherGroupPage />} />
                <Route path="journal" element={<TeacherGroupPicker />} />
                <Route path="students" element={<Navigate to="../groups" relative="path" replace />} />
                <Route path="students/:studentId" element={<TeacherStudentPage />} />
                <Route path="results" element={<TeacherResultsPage />} />
                <Route path="retakes" element={<TeacherRetakesPage />} />
                <Route path="ended" element={<TeacherEndedGroupsPage />} />
                <Route path="course-plan" element={<CoursePlansPage />} />
                <Route path="kpi" element={<TeacherKpiPage />} />
                <Route path="events" element={<TeacherEventsPage />} />
                <Route path="profile" element={<TeacherProfilePage />} />
                <Route path="messages" element={<Navigate to="../groups" relative="path" replace />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : isAdminSubdomain ? (
          <>
            <Route path="/login" element={<SharedLoginEntry />} />
            {panelRoutes('')}
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : (
          <>
            <Route path="/" element={<HomePage />} />
            <Route path="/kurs" element={<CourseLeadPage />} />
            <Route path="/login" element={<SharedLoginEntry />} />
            <Route path="/admin/login" element={<LoginAliasRedirect />} />
            <Route path="/qabul/login" element={<LoginAliasRedirect />} />
            <Route path="/teacher/login" element={<LoginAliasRedirect />} />
            <Route path="/publisher/login" element={<LoginAliasRedirect />} />
            <Route path="/examiner/login" element={<LoginAliasRedirect />} />
            <Route path="/warehouse/login" element={<LoginAliasRedirect />} />
            <Route path="/branch/login" element={<LoginAliasRedirect />} />
            <Route path="/yurist/login" element={<LoginAliasRedirect />} />
            <Route path="/accountant/login" element={<LoginAliasRedirect />} />
            <Route path="/hr/login" element={<LoginAliasRedirect />} />
            <Route path="/support/login" element={<LoginAliasRedirect />} />
            <Route path="/sotuv/login" element={<LoginAliasRedirect />} />
            <Route path="/author/login" element={<LoginAliasRedirect />} />
            <Route path="/qabul" element={<Navigate to="/admin/exam" replace />} />
            {tabletRoutes('')}
            <Route element={<TeacherProtectedRoute />}>
              <Route path="/teacher" element={<TeacherLayout />}>
                <Route index element={<Navigate to="today" replace />} />
                <Route path="tickets" element={<TicketsPage />} />
                <Route path="today" element={<TeacherTodayPage />} />
                <Route path="schedule" element={<TeacherSchedulePage />} />
                <Route path="tasks" element={<TeacherTasksPage />} />
                <Route path="groups" element={<TeacherGroupsPage />} />
                <Route path="groups/:groupId" element={<TeacherGroupPage />} />
                <Route path="journal" element={<TeacherGroupPicker />} />
                <Route path="students" element={<Navigate to="../groups" relative="path" replace />} />
                <Route path="students/:studentId" element={<TeacherStudentPage />} />
                <Route path="results" element={<TeacherResultsPage />} />
                <Route path="retakes" element={<TeacherRetakesPage />} />
                <Route path="ended" element={<TeacherEndedGroupsPage />} />
                <Route path="kpi" element={<TeacherKpiPage />} />
                <Route path="events" element={<TeacherEventsPage />} />
                <Route path="profile" element={<TeacherProfilePage />} />
                <Route path="messages" element={<Navigate to="../groups" relative="path" replace />} />
              </Route>
            </Route>
            {panelRoutes('/admin')}
            <Route element={<ExaminerProtectedRoute />}>
              <Route path="/examiner" element={<ExaminerLayout />} />
            </Route>
            {bookflowRoutes('warehouse', '/warehouse')}
            {bookflowRoutes('branch', '/branch')}
            {yuristRoutes('/yurist')}
            {accountantRoutes('/accountant')}
            {hrRoutes('/hr')}
            {supportRoutes('/support')}
            {salesRoutes('/sotuv')}
            {authorRoutes('/author')}
            <Route element={<PublisherProtectedRoute />}>
              <Route path="/publisher" element={<PublisherShell />}>
                <Route index element={<PublisherDashboard />} />
                <Route path="print-orders" element={<PublisherPrintOrders />} />
                <Route path="books" element={<PublisherBooks />} />
                <Route path="accounts" element={<PublisherAccounts />} />
                <Route path="tasks" element={<TasksPage />} />
                <Route path="profile" element={<ProfilePage />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        )}
      </Routes>
    </BrowserRouter>
  );
}
