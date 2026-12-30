import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import AppLayout from '../components/AppLayout';
import ErrorBoundary from '../components/ui/ErrorBoundary';
import { Loading } from '../components/ui/States';
import NotFoundPage from '../features/account/NotFoundPage';

const page = (loader) => lazy(loader);
const LoginPage = page(() => import('../features/auth/LoginPage'));
const ForgotPasswordPage = page(() => import('../features/auth/ForgotPasswordPage'));
const ResetPasswordPage = page(() => import('../features/auth/ResetPasswordPage'));
const ChangePasswordPage = page(() => import('../features/auth/ChangePasswordPage'));
const ProfilePage = page(() => import('../features/account/ProfilePage'));
const NotificationsPage = page(() => import('../features/account/NotificationsPage'));
const DashboardPage = page(() => import('../features/dashboard/DashboardPage'));
const EmployeesPage = page(() => import('../features/employees/EmployeesPage'));
const TeamPage = page(() => import('../features/employees/TeamPage'));
const AttendancePage = page(() => import('../features/attendance/AttendancePage'));
const LeavePage = page(() => import('../features/leave/LeavePage'));
const PayrollPage = page(() => import('../features/payroll/PayrollPage'));
const PayslipPage = page(() => import('../features/payroll/PayslipPage'));
const PayrollReportsPage = page(() => import('../features/payroll/PayrollReportsPage'));
const ExpensesPage = page(() => import('../features/expenses/ExpensesPage'));
const ProjectsPage = page(() => import('../features/projects/ProjectsPage'));
const TasksPage = page(() => import('../features/tasks/TasksPage'));
const TicketsPage = page(() => import('../features/tickets/TicketsPage'));
const AnnouncementsPage = page(() => import('../features/announcements/AnnouncementsPage'));
const MeetingsPage = page(() => import('../features/meetings/MeetingsPage'));
const SettingsPage = page(() => import('../features/settings/SettingsPage'));
const AuditLogPage = page(() => import('../features/settings/AuditLogPage'));
const CompaniesPage = page(() => import('../features/platform/CompaniesPage'));
const SubscriptionsPage = page(() => import('../features/platform/SubscriptionsPage'));
const PermissionsPage = page(() => import('../features/platform/PermissionsPage'));
const SystemAnalyticsPage = page(() => import('../features/platform/SystemAnalyticsPage'));

/** Route guard: the nav key must be in the user's server-computed navigation. */
function Allowed({ nav, children }) {
  const { hasNav } = useAuth();
  return hasNav(nav) ? children : <NotFoundPage forbidden />;
}

const MODULE_ROUTES = [
  ['employees', EmployeesPage], ['team', TeamPage], ['attendance', AttendancePage], ['leave', LeavePage],
  ['payroll', PayrollPage], ['payslip', PayslipPage], ['payroll-reports', PayrollReportsPage], ['expenses', ExpensesPage],
  ['projects', ProjectsPage], ['tasks', TasksPage], ['tickets', TicketsPage], ['announcements', AnnouncementsPage],
  ['meetings', MeetingsPage], ['settings', SettingsPage], ['audit-log', AuditLogPage], ['companies', CompaniesPage],
  ['subscriptions', SubscriptionsPage], ['permissions', PermissionsPage], ['system-analytics', SystemAnalyticsPage],
];

export default function App() {
  return (
    <BrowserRouter>
      <ErrorBoundary>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/change-password" element={<ChangePasswordPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              {MODULE_ROUTES.map(([nav, Component]) => (
                <Route key={nav} path={`/${nav}`} element={<Allowed nav={nav}><Component /></Allowed>} />
              ))}
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </BrowserRouter>
  );
}
