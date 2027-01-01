import { useEffect, type ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';

import HomePage from './HomePage';

import AdminLogin from './admin/admin/AdminLogin';
import { getUserRole, peekSignedOutFlag } from './services/auth';
import ProtectedRoute from './admin/ProtectedRoute';

import FilialRail from './components/FilialRail';
import { ImpersonationBar } from './components/ImpersonationBar';
import AccountantProtectedRoute from './accountant/AccountantProtectedRoute';
import HrProtectedRoute from './hr/HrProtectedRoute';
import SupportProtectedRoute from './support/SupportProtectedRoute';
import SalesProtectedRoute from './sales/SalesProtectedRoute';
import AuthorProtectedRoute from './author/AuthorProtectedRoute';
import TeacherProtectedRoute from './admin/TeacherProtectedRoute';
import YuristProtectedRoute from './legal/YuristProtectedRoute';
import ExaminerProtectedRoute from './admin/ExaminerProtectedRoute';
import { isPanelHost, sharedLoginHostname } from './services/subdomains';
import PublisherProtectedRoute from './publisher/PublisherProtectedRoute';
import BookflowProtectedRoute from './bookflow/BookflowProtectedRoute';
import TabletProtectedRoute from './qabul/TabletProtectedRoute';
import { lazyPage } from './lib/lazyPage';

// Har sahifa alohida chunk: ochiq sayt va Mini App admin panel kodini yuklamaydi.
const KpiPage = lazyPage(() => import('./admin/KpiPage'));
const PanelShell = lazyPage(() => import('./admin/PanelShell'));
const ProfilePage = lazyPage(() => import('./components/ProfilePage'));
const AdminDashboard = lazyPage(() => import('./admin/AdminDashboard'));
const CoursesPage = lazyPage(() => import('./admin/CoursesPage'));
const ApplicationsPage = lazyPage(() => import('./admin/ApplicationsPage'));
const SchedulePage = lazyPage(() => import('./admin/SchedulePage'));
const TeachersPage = lazyPage(() => import('./admin/TeachersPage'));
const StudentsPage = lazyPage(() => import('./admin/StudentsPage'));
const StudentsImportPage = lazyPage(() => import('./admin/StudentsImportPage'));
const DealsPage = lazyPage(() => import('./admin/DealsPage'));
const CoursePlansAdminPage = lazyPage(() => import('./course-plans/CoursePlansAdminPage'));
const CoursePlansPage = lazyPage(() => import('./course-plans/CoursePlansPage'));
const TopicTestsPage = lazyPage(() => import('./course-plans/TopicTestsPage'));
const StudentProfilePage = lazyPage(() => import('./admin/StudentProfilePage'));
const TransfersPage = lazyPage(() => import('./admin/TransfersPage'));
const RegisterStudentPage = lazyPage(() => import('./admin/RegisterStudentPage'));
const ExaminerPanel = lazyPage(() => import('./admin/ExaminerPanel'));
const ExamResultsPage = lazyPage(() => import('./admin/ExaminerPanel').then((m) => ({ default: m.ExamResultsPage })));
const ExamTabletsPage = lazyPage(() => import('./admin/ExaminerPanel').then((m) => ({ default: m.ExamTabletsPage })));
const ExamEventPage = lazyPage(() => import('./admin/ExamEventPage'));
const ExamEventsPage = lazyPage(() => import('./admin/ExamEventsPage'));
const GroupsPage = lazyPage(() => import('./admin/GroupsPage'));
const UsersPage = lazyPage(() => import('./admin/UsersPage'));
const SalariesPage = lazyPage(() => import('./admin/SalariesPage'));
const FinesPage = lazyPage(() => import('./admin/FinesPage'));
const LessonControlPage = lazyPage(() => import('./admin/LessonControlPage'));
const EmployeesImportPage = lazyPage(() => import('./admin/EmployeesImportPage'));
const HrAttendancePage = lazyPage(() => import('./admin/HrAttendancePage'));
const HrGradingPage = lazyPage(() => import('./admin/HrGrading'));
const HrDashboardPage = lazyPage(() => import('./admin/HrDashboardPage'));
const StaffExamEditorPage = lazyPage(() => import('./hr/StaffExams').then((m) => ({ default: m.StaffExamEditorPage })));
const StaffExamsPage = lazyPage(() => import('./hr/StaffExams').then((m) => ({ default: m.StaffExamsPage })));
const HrLeavesPage = lazyPage(() => import('./admin/HrLeavesPage'));
const HrResultsPage = lazyPage(() => import('./admin/HrExamResults'));
const HrPayrollPage = lazyPage(() => import('./admin/HrPayrollPage'));
const HrPeoplePage = lazyPage(() => import('./admin/HrPeoplePage'));
const EmployeeProfilePage = lazyPage(() => import('./admin/EmployeeProfilePage'));
const VacancyPage = lazyPage(() => import('./vacancy/VacancyPage'));
const HrSettingsPage = lazyPage(() => import('./admin/HrSettingsPage'));
const HrGuidesPage = lazyPage(() => import('./admin/HrGuidesPage'));
const BooksPage = lazyPage(() => import('./admin/BooksPage'));
const SitePage = lazyPage(() => import('./admin/SitePage'));
const RoomsPage = lazyPage(() => import('./admin/RoomsPage'));
const ShopPage = lazyPage(() => import('./admin/ShopPage'));
const FinancePage = lazyPage(() => import('./admin/FinancePage'));
const RetentionPage = lazyPage(() => import('./admin/RetentionPage'));
const TeacherRatingPage = lazyPage(() => import('./admin/TeacherRatingPage'));
const AccountantShell = lazyPage(() => import('./accountant/AccountantShell'));
const AccountantDashboard = lazyPage(() => import('./accountant/AccountantDashboard'));
const CashPage = lazyPage(() => import('./accountant/CashPage'));
const BookMoneyPage = lazyPage(() => import('./accountant/BookMoneyPage'));
const PayoutsPage = lazyPage(() => import('./accountant/PayoutsPage'));
const PartnerRewardsPage = lazyPage(() => import('./accountant/PartnerRewardsPage'));
const HrShell = lazyPage(() => import('./hr/HrShell'));
const SupportShell = lazyPage(() => import('./support/SupportShell'));
const SalesShell = lazyPage(() => import('./sales/SalesShell'));
const LeadsPage = lazyPage(() => import('./sales/LeadsPage'));
const CampaignsPage = lazyPage(() => import('./sales/CampaignsPage'));
const WaitingGroupsPage = lazyPage(() => import('./sales/WaitingGroupsPage'));
const CourseLeadPage = lazyPage(() => import('./sales/CourseLeadPage'));
const PartnerPage = lazyPage(() => import('./sales/PartnerPage'));
const ProjectsHub = lazyPage(() => import('./projects/ProjectsHub'));
const SupportEarningsPage = lazyPage(() => import('./support/SupportEarningsPage'));
const MakeupsPage = lazyPage(() => import('./makeups/MakeupsPage'));
const SalesOverviewPage = lazyPage(() => import('./admin/SalesOverviewPage'));
const SettingsPage = lazyPage(() => import('./admin/SettingsPage'));
const ListsPage = lazyPage(() => import('./admin/ListsPage'));
const TasksPage = lazyPage(() => import('./admin/TasksPage'));
const AttendancePage = lazyPage(() => import('./admin/AttendancePage'));
const PhonesPage = lazyPage(() => import('./admin/PhonesPage'));
const AuthorShell = lazyPage(() => import('./author/AuthorShell'));
const SubjectsPage = lazyPage(() => import('./author/SubjectsPage'));
const AuthorDashboard = lazyPage(() => import('./author/AuthorDashboard'));
const PlacementBankPage = lazyPage(() => import('./author/PlacementBankPage'));
const PsychQuestionsPage = lazyPage(() => import('./author/PsychQuestionsPage'));
const PapersPage = lazyPage(() => import('./author/PapersPage'));
const PaperEditorPage = lazyPage(() => import('./author/PaperEditorPage'));
const PanelHome = lazyPage(() => import('./admin/PanelHome'));
const ManagerHome = lazyPage(() => import('./admin/ManagerHome'));
const TeacherLayout = lazyPage(() => import('./teacher/TeacherLayout'));
const TeacherTodayPage = lazyPage(() => import('./teacher/TeacherTodayPage'));
const TeacherTasksPage = lazyPage(() => import('./teacher/TeacherTasksPage'));
const WeeklyReviewPage = lazyPage(() => import('./quality/WeeklyReviewPage'));
const SupportBookingsPage = lazyPage(() => import('./quality/SupportBookingsPage'));
const TeacherGroupPage = lazyPage(() => import('./teacher/TeacherGroupPage'));
const TeacherStudentPage = lazyPage(() => import('./teacher/TeacherStudentPage'));
const TeacherResultsPage = lazyPage(() => import('./teacher/TeacherResultsPage'));
const TicketsPage = lazyPage(() => import('./components/TicketsPage'));
const MyCreditPage = lazyPage(() => import('./components/MyCreditPage'));
const CreditsPage = lazyPage(() => import('./admin/CreditsPage'));
const KpiReviewPage = lazyPage(() => import('./admin/KpiReviewPage'));
const TeacherEndedGroupsPage = lazyPage(() => import('./teacher/TeacherEndedGroupsPage'));
const EndedGroupsPage = lazyPage(() => import('./admin/EndedGroupsPage'));
const TeacherRetakesPage = lazyPage(() => import('./teacher/TeacherRetakesPage'));
const TeacherKpiPage = lazyPage(() => import('./teacher/TeacherKpiPage'));
const ResultsReviewPage = lazyPage(() => import('./admin/ResultsReviewPage'));
const GroupsHubPage = lazyPage(() => import('./admin/GroupsHubPage'));
const TeacherEventsPage = lazyPage(() => import('./teacher/TeacherEventsPage'));
const TeacherProfilePage = lazyPage(() => import('./teacher/TeacherProfilePage'));
const MessagesInboxPage = lazyPage(() => import('./admin/MessagesInboxPage'));
const LegalCasesPage = lazyPage(() => import('./admin/LegalCasesPage'));
const YuristShell = lazyPage(() => import('./legal/YuristShell'));
const LegalDashboardPage = lazyPage(() => import('./legal/LegalDashboardPage'));
const LegalDebtorsPage = lazyPage(() => import('./legal/LegalDebtorsPage'));
const EventsManagePage = lazyPage(() => import('./admin/EventsManagePage'));
const TeacherGroupsPage = lazyPage(() => import('./teacher/TeacherGroupsPage'));
const TeacherGroupPicker = lazyPage(() => import('./teacher/TeacherGroupPicker'));
const TeacherSchedulePage = lazyPage(() => import('./teacher/TeacherSchedulePage'));
const ExaminerLayout = lazyPage(() => import('./examiner/ExaminerLayout'));
const PublisherShell = lazyPage(() => import('./publisher/components/PublisherShell'));
const PublisherDashboard = lazyPage(() => import('./publisher/DashboardPage'));
const PublisherPrintOrders = lazyPage(() => import('./publisher/PrintOrdersPage'));
const PublisherBooks = lazyPage(() => import('./publisher/BooksPage'));
const PublisherAccounts = lazyPage(() => import('./publisher/AccountsPage'));
const TelegramTeacherApp = lazyPage(() => import('./telegram/TelegramTeacherApp'));
const TelegramEntry = lazyPage(() => import('./telegram/TelegramEntry'));
const TelegramHrApp = lazyPage(() => import('./telegram/hr/TelegramHrApp'));
const TelegramPartnerApp = lazyPage(() => import('./telegram/partner/TelegramPartnerApp'));
const StudentApp = lazyPage(() => import('./student/StudentApp'));
const PortalShell = lazyPage(() => import('./bookflow/PortalShell'));
const BranchDashboard = lazyPage(() => import('./bookflow/branch/BranchDashboard'));
const BranchRequests = lazyPage(() => import('./bookflow/branch/BranchRequests'));
const BranchStock = lazyPage(() => import('./bookflow/branch/BranchStock'));
const BranchPayments = lazyPage(() => import('./bookflow/branch/BranchPayments'));
const BranchSales = lazyPage(() => import('./bookflow/branch/BranchSales'));
const WarehouseDashboard = lazyPage(() => import('./bookflow/warehouse/WarehouseDashboard'));
const WarehouseRequests = lazyPage(() => import('./bookflow/warehouse/WarehouseRequests'));
const WarehouseStock = lazyPage(() => import('./bookflow/warehouse/WarehouseStock'));
const WarehousePrintOrders = lazyPage(() => import('./bookflow/warehouse/WarehousePrintOrders'));
const WarehousePayments = lazyPage(() => import('./bookflow/warehouse/WarehousePayments'));
const WarehouseSupplier = lazyPage(() => import('./bookflow/warehouse/WarehouseSupplier'));
const TabletPage = lazyPage(() => import('./qabul/TabletPage'));
const TabletPicker = lazyPage(() => import('./qabul/TabletPage').then((m) => ({ default: m.TabletPicker })));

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
 * Yoshulli menyusidan olib tashlangan sahifa (qabul, imtihonsiz qolganlar, arizalar, guruh natijalari...): u boshqa xodimning
 * ishi. Yoshulli eski havola yoki manzil bilan kirsa, uning o'rnidagi sahifa ochiladi; boshqa rollar uchun sahifa joyida.
 */
function OwnerElsewhere({ to, children }: { to: string; children: ReactNode }) {
  return getUserRole() === 'superadmin' ? <Navigate to={to} replace /> : <>{children}</>;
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
          <Route path="credit" element={<MyCreditPage />} />
          <Route path="kpi-review" element={<KpiReviewPage />} />

          <Route element={<ProtectedRoute roles={['superadmin', 'manager', 'head_manager', 'head_teacher', 'examiner']} />}>
            <Route path="course-plans" element={<CoursePlansAdminPage />} />
          </Route>
          <Route element={<ProtectedRoute roles={['superadmin', 'examiner']} />}>
            <Route path="topic-tests" element={<TopicTestsPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={['superadmin', 'manager', 'head_manager', 'head_teacher']} />}>
            <Route path="groups" element={<GroupsPage />} />
            <Route path="rooms" element={<RoomsPage />} />
            <Route path="attendance" element={<AttendancePage />} />
            <Route path="phones" element={<PhonesPage />} />
            <Route path="lesson-control" element={<LessonControlPage />} />
            <Route path="results" element={<OwnerElsewhere to={`${base}/group-hub?tab=results`}><ResultsReviewPage /></OwnerElsewhere>} />
            <Route path="ended-groups" element={<OwnerElsewhere to={`${base}/group-hub?tab=ended`}><EndedGroupsPage /></OwnerElsewhere>} />
            <Route path="group-hub" element={<GroupsHubPage />} />
            <Route path="events" element={<EventsManagePage />} />
            <Route path="makeups" element={<MakeupsPage mode="manage" />} />
          </Route>

          <Route element={<ProtectedRoute roles={['superadmin', 'manager', 'head_manager']} />}>
            <Route path="students" element={<OwnerElsewhere to={`${base}/roster`}><StudentsPage /></OwnerElsewhere>} />
            <Route path="roster" element={<StudentsPage mode="enrolled" />} />
            <Route path="today" element={<ManagerHome />} />
            <Route path="untested" element={<OwnerElsewhere to={`${base}/roster`}><StudentsPage mode="untested" /></OwnerElsewhere>} />
            <Route path="deals" element={<DealsPage mode="manager" />} />
            <Route path="students/import" element={<StudentsImportPage />} />
            <Route path="students/new" element={<RegisterStudentPage />} />
            <Route path="students/:id/edit" element={<RegisterStudentPage />} />
            <Route path="students/:id" element={<StudentProfilePage />} />
            <Route path="transfers" element={<TransfersPage />} />
            <Route path="projects" element={<ProjectsHub />} />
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
            <Route path="teacher-rating" element={<TeacherRatingPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={['superadmin']} />}>
            <Route path="books" element={<BooksPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={['superadmin']} />}>
            <Route path="users" element={<UsersPage />} />
            <Route path="salaries" element={<SalariesPage />} />
            <Route path="cash" element={<CashPage />} />
            <Route path="payouts" element={<PayoutsPage />} />
            <Route path="partner-rewards" element={<PartnerRewardsPage />} />
            <Route path="expenses" element={<FinancePage only="expenses" />} />
            <Route path="fines" element={<FinesPage />} />
            <Route path="courses" element={<CoursesPage />} />
            <Route path="applications" element={<OwnerElsewhere to={`${base}/sales-overview`}><ApplicationsPage /></OwnerElsewhere>} />
            <Route path="schedule" element={<SchedulePage />} />
            <Route path="teachers" element={<TeachersPage />} />
            <Route path="site" element={<SitePage />} />
            <Route path="reports" element={<Navigate to={`${base}/analytics`} replace />} />
            {/* Analitika bosh sahifaga birlashtirildi (28.12): eski havolalar shu yerga olib keladi. */}
            <Route path="analytics" element={<Navigate to={root} replace />} />
            <Route path="sales-overview" element={<SalesOverviewPage />} />
            <Route path="kpi" element={<KpiPage />} />
            <Route path="credits" element={<CreditsPage />} />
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
        <Route path="tasks" element={<TasksPage />} />
        <Route path="tickets" element={<TicketsPage />} />
        <Route path="credit" element={<MyCreditPage />} />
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
        <Route path="tasks" element={<TasksPage />} />
        <Route path="tickets" element={<TicketsPage />} />
        <Route path="credit" element={<MyCreditPage />} />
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
        {/* Sinov testi alohida tuzilmaydi (yo'riqnoma darslaridan): eski havolalar fan imtihonlariga. */}
        <Route path="tests" element={<Navigate to="../exams" replace />} />
        <Route path="tests/:id" element={<Navigate to="../../exams" replace />} />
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
        <Route path="tasks" element={<TasksPage />} />
        <Route path="tickets" element={<TicketsPage />} />
        <Route path="credit" element={<MyCreditPage />} />
        <Route path="kpi-review" element={<KpiReviewPage />} />
        <Route path="payroll" element={<HrPayrollPage />} />
        <Route path="kpi" element={<KpiPage />} />
        <Route path="deals" element={<DealsPage mode="accountant" />} />
        <Route path="credits" element={<CreditsPage />} />
        <Route path="finance" element={<FinancePage />} />
        <Route path="cash" element={<CashPage />} />
        <Route path="book-money" element={<BookMoneyPage />} />
        <Route path="payouts" element={<PayoutsPage />} />
        <Route path="partner-rewards" element={<PartnerRewardsPage />} />
        <Route path="projects" element={<ProjectsHub tabs={["students", "money"]} />} />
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
        <Route path="tasks" element={<TasksPage />} />
        <Route path="tickets" element={<TicketsPage />} />
        <Route path="credit" element={<MyCreditPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="earnings" element={<SupportEarningsPage />} />
        <Route path="bookings" element={<SupportBookingsPage />} />
        <Route path="weekly-review" element={<WeeklyReviewPage />} />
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
        <Route path="waiting-groups" element={<WaitingGroupsPage />} />
        <Route path="tasks" element={<TasksPage />} />
        <Route path="tickets" element={<TicketsPage />} />
        <Route path="credit" element={<MyCreditPage />} />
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
        <Route path="tasks" element={<TasksPage />} />
        <Route path="tickets" element={<TicketsPage />} />
        <Route path="credit" element={<MyCreditPage />} />
        <Route path="placement" element={<PlacementBankPage />} />
        <Route path="psych" element={<PsychQuestionsPage />} />
        <Route path="subjects" element={<SubjectsPage />} />
        <Route path="exams" element={<PapersPage />} />
        <Route path="exams/:slug" element={<PapersPage />} />
        <Route path="exams/:slug/:id" element={<PaperEditorPage />} />
        <Route path="papers" element={<PapersPage />} />
        <Route path="papers/:id" element={<PaperEditorPage />} />
        <Route path="course-plans" element={<CoursePlansPage readOnly />} />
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
            <Route path="credit" element={<MyCreditPage />} />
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
            <Route path="credit" element={<MyCreditPage />} />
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
  const isAccountantSubdomain = hostname.startsWith('accountant.') || hostname.startsWith('boshmoliya.');
  const isHrSubdomain = hostname.startsWith('hr.');
  const isSupportSubdomain = hostname.startsWith('support.');
  const isSalesSubdomain = hostname.startsWith('sotuv.');
  const isAuthorSubdomain = hostname.startsWith('author.');

  return (
    <BrowserRouter>
      <FilialRail />
      <ImpersonationBar />
      <Routes>
        <Route path="/telegram" element={<TelegramEntry />} />
        <Route path="/telegram/teacher" element={<TelegramTeacherApp />} />
        <Route path="/telegram/hr" element={<TelegramHrApp />} />
        <Route path="/telegram/partner" element={<TelegramPartnerApp />} />
        <Route path="/vakansiya" element={<VacancyPage />} />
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
                <Route path="credit" element={<MyCreditPage />} />
                <Route path="today" element={<TeacherTodayPage />} />
                <Route path="schedule" element={<TeacherSchedulePage />} />
                <Route path="tasks" element={<TeacherTasksPage />} />
                <Route path="weekly-review" element={<WeeklyReviewPage />} />
                <Route path="groups" element={<TeacherGroupsPage />} />
                <Route path="groups/:groupId" element={<TeacherGroupPage />} />
                <Route path="journal" element={<TeacherGroupPicker />} />
                <Route path="students" element={<Navigate to="../groups" relative="path" replace />} />
                <Route path="students/:studentId" element={<TeacherStudentPage />} />
                <Route path="results" element={<TeacherResultsPage />} />
                <Route path="retakes" element={<TeacherRetakesPage />} />
                <Route path="rating" element={<TeacherRatingPage />} />
                <Route path="ended" element={<TeacherEndedGroupsPage />} />
                <Route path="course-plan" element={<CoursePlansPage readOnly />} />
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
            <Route path="/hamkor" element={<PartnerPage />} />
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
                <Route path="credit" element={<MyCreditPage />} />
                <Route path="today" element={<TeacherTodayPage />} />
                <Route path="schedule" element={<TeacherSchedulePage />} />
                <Route path="tasks" element={<TeacherTasksPage />} />
                <Route path="weekly-review" element={<WeeklyReviewPage />} />
                <Route path="groups" element={<TeacherGroupsPage />} />
                <Route path="groups/:groupId" element={<TeacherGroupPage />} />
                <Route path="journal" element={<TeacherGroupPicker />} />
                <Route path="students" element={<Navigate to="../groups" relative="path" replace />} />
                <Route path="students/:studentId" element={<TeacherStudentPage />} />
                <Route path="results" element={<TeacherResultsPage />} />
                <Route path="retakes" element={<TeacherRetakesPage />} />
                <Route path="rating" element={<TeacherRatingPage />} />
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
            <Route path="/loyiha/*" element={<Navigate to="/" replace />} />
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
