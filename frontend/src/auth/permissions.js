/** Mirrors backend/src/shared/auth/permissions.ts — the server is the authority; this only shapes the UI. */
export const P = {
  PlatformCompanies: 'platform.companies.manage', PlatformPlans: 'platform.plans.manage', PlatformAnalytics: 'platform.analytics.view', PlatformAudit: 'platform.audit.view',
  OrgView: 'org.settings.view', OrgManage: 'org.settings.manage',
  EmployeesDirectory: 'employees.directory', EmployeesView: 'employees.view', EmployeesSensitive: 'employees.view_sensitive', EmployeesManage: 'employees.manage', LoginsCreate: 'logins.create', TeamView: 'team.view',
  AttendanceSelf: 'attendance.self', AttendanceTeam: 'attendance.view_team', AttendanceAll: 'attendance.view_all', AttendanceManage: 'attendance.manage',
  LeaveSelf: 'leave.self', LeaveApproveTeam: 'leave.approve_team', LeaveApproveHr: 'leave.approve_hr', LeaveViewAll: 'leave.view_all', LeaveManageBalances: 'leave.manage_balances',
  PayrollView: 'payroll.view', PayrollProcess: 'payroll.process', PayrollApprove: 'payroll.approve', PayrollDisburse: 'payroll.disburse', PayrollReports: 'payroll.reports', PayrollSettings: 'payroll.settings', PayslipSelf: 'payslip.self',
  ExpensesSelf: 'expenses.self', ExpensesApprove: 'expenses.approve',
  ProjectsView: 'projects.view', ProjectsManage: 'projects.manage', TasksSelf: 'tasks.self', TasksManage: 'tasks.manage',
  TicketsSelf: 'tickets.self', TicketsManage: 'tickets.manage',
  AnnouncementsView: 'announcements.view', AnnouncementsPublish: 'announcements.publish', MeetingsSelf: 'meetings.self', MeetingsViewAll: 'meetings.view_all',
  AuditView: 'audit.view',
};
