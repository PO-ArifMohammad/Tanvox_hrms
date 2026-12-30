import type { Role } from '../../generated/prisma/client';

/**
 * Permission catalog. Authorization is always checked against these strings on the
 * server; the frontend only mirrors them to decide what to show.
 */
export const P = {
  // Platform (Super Admin)
  PlatformCompanies: 'platform.companies.manage',
  PlatformPlans: 'platform.plans.manage',
  PlatformAnalytics: 'platform.analytics.view',
  PlatformAudit: 'platform.audit.view',

  // Organization settings
  OrgView: 'org.settings.view',
  OrgManage: 'org.settings.manage',

  // Employees
  EmployeesDirectory: 'employees.directory',
  EmployeesView: 'employees.view',
  EmployeesSensitive: 'employees.view_sensitive',
  EmployeesManage: 'employees.manage',
  /** Create logins for the roles listed in CREATES_LOGINS_FOR, and reset their passwords. */
  LoginsCreate: 'logins.create',
  TeamView: 'team.view',

  // Attendance
  AttendanceSelf: 'attendance.self',
  AttendanceTeam: 'attendance.view_team',
  AttendanceAll: 'attendance.view_all',
  AttendanceManage: 'attendance.manage',

  // Leave
  LeaveSelf: 'leave.self',
  LeaveApproveTeam: 'leave.approve_team',
  LeaveApproveHr: 'leave.approve_hr',
  LeaveViewAll: 'leave.view_all',
  LeaveManageBalances: 'leave.manage_balances',

  // Payroll
  PayrollView: 'payroll.view',
  PayrollProcess: 'payroll.process',
  PayrollApprove: 'payroll.approve',
  PayrollDisburse: 'payroll.disburse',
  PayrollReports: 'payroll.reports',
  PayrollSettings: 'payroll.settings',
  PayslipSelf: 'payslip.self',

  // Expenses
  ExpensesSelf: 'expenses.self',
  ExpensesApprove: 'expenses.approve',

  // Projects & tasks
  ProjectsView: 'projects.view',
  ProjectsManage: 'projects.manage',
  TasksSelf: 'tasks.self',
  TasksManage: 'tasks.manage',

  // Tickets
  TicketsSelf: 'tickets.self',
  TicketsManage: 'tickets.manage',

  // Communication
  AnnouncementsView: 'announcements.view',
  AnnouncementsPublish: 'announcements.publish',
  MeetingsSelf: 'meetings.self',
  MeetingsViewAll: 'meetings.view_all',

  // Compliance
  AuditView: 'audit.view',
} as const;

export type Permission = (typeof P)[keyof typeof P];

const EVERY_EMPLOYEE: Permission[] = [
  P.EmployeesDirectory, P.AttendanceSelf, P.LeaveSelf, P.PayslipSelf, P.ExpensesSelf,
  P.TasksSelf, P.TicketsSelf, P.AnnouncementsView, P.MeetingsSelf, P.OrgView,
];

/** Self-service roles (Employee, BDE, Marketing, …): no Expenses module, no task assigning. */
const STAFF: Permission[] = EVERY_EMPLOYEE.filter((p) => p !== P.ExpensesSelf);

/** Shared by every people-manager role: see the team, their attendance, approve their leave. */
const LINE_MANAGER: Permission[] = [P.TeamView, P.AttendanceTeam, P.LeaveApproveTeam];

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  SUPER_ADMIN: [P.PlatformCompanies, P.PlatformPlans, P.PlatformAnalytics, P.PlatformAudit],

  // Chief Executive — sees everything, final approver for payroll.
  CEO: [
    ...EVERY_EMPLOYEE, ...LINE_MANAGER,
    P.LoginsCreate,
    P.EmployeesView, P.EmployeesSensitive,
    P.AttendanceAll,
    P.LeaveApproveHr, P.LeaveViewAll,
    P.PayrollView, P.PayrollApprove, P.PayrollReports,
    P.ExpensesApprove,
    P.ProjectsView, P.ProjectsManage, P.TasksManage,
    P.TicketsManage,
    P.AnnouncementsPublish, P.MeetingsViewAll,
    P.AuditView,
  ],

  // Chief Financial Officer — payroll approval, cost reporting and expense sign-off.
  CFO: [
    ...EVERY_EMPLOYEE, ...LINE_MANAGER,
    P.EmployeesView, P.EmployeesSensitive,
    P.AttendanceAll, P.LeaveViewAll,
    P.PayrollView, P.PayrollApprove, P.PayrollReports,
    P.ExpensesApprove,
    P.ProjectsView,
    P.AnnouncementsPublish, P.MeetingsViewAll,
    P.AuditView,
  ],

  // Chief Operating Officer — runs day-to-day operations across departments.
  COO: [
    ...EVERY_EMPLOYEE, ...LINE_MANAGER,
    P.LoginsCreate,
    P.EmployeesView,
    P.AttendanceAll, P.LeaveViewAll,
    P.PayrollReports,
    P.ExpensesApprove,
    P.ProjectsView, P.ProjectsManage, P.TasksManage,
    P.TicketsManage,
    P.AnnouncementsPublish, P.MeetingsViewAll,
    P.AuditView,
  ],

  // Chief Technology Officer — engineering, projects and the IT helpdesk.
  CTO: [
    ...EVERY_EMPLOYEE, ...LINE_MANAGER,
    P.EmployeesView,
    P.ProjectsView, P.ProjectsManage, P.TasksManage,
    P.TicketsManage,
    P.AnnouncementsPublish,
  ],

  // Chief Information Officer — IT systems, the helpdesk and information governance.
  CIO: [
    ...EVERY_EMPLOYEE, ...LINE_MANAGER,
    P.EmployeesView,
    P.ProjectsView,
    P.TicketsManage,
    P.AnnouncementsPublish,
    P.AuditView,
  ],

  // Project Manager — owns projects, assigns work and posts announcements.
  PROJECT_MANAGER: [
    ...EVERY_EMPLOYEE, ...LINE_MANAGER,
    P.EmployeesView,
    P.ProjectsView, P.ProjectsManage, P.TasksManage,
    P.AnnouncementsPublish,
  ],

  // Project Lead — leads delivery on assigned projects: staffs and assigns work, but
  // creating or reshaping projects stays with the Project Manager.
  PROJECT_LEAD: [
    ...EVERY_EMPLOYEE, ...LINE_MANAGER,
    P.EmployeesView,
    P.ProjectsView, P.TasksManage,
  ],

  // Team Lead — runs a team: projects, tasks, attendance, first-level leave approval, announcements.
  TEAM_LEAD: [
    ...EVERY_EMPLOYEE, ...LINE_MANAGER,
    P.ProjectsView, P.ProjectsManage, P.TasksManage,
    P.AnnouncementsPublish,
  ],

  // Production Officer — shop-floor staff, shifts and facilities issues.
  PRODUCTION_OFFICER: [
    ...EVERY_EMPLOYEE, ...LINE_MANAGER,
    P.EmployeesView,
    P.ProjectsView, P.TasksManage,
    P.TicketsManage,
    P.AnnouncementsPublish,
  ],

  HR_MANAGER: [
    ...EVERY_EMPLOYEE, ...LINE_MANAGER,
    P.LoginsCreate,
    P.EmployeesView, P.EmployeesSensitive, P.EmployeesManage,
    P.AttendanceAll, P.AttendanceManage,
    P.LeaveApproveHr, P.LeaveViewAll, P.LeaveManageBalances,
    P.PayrollView, P.PayrollProcess, P.PayrollDisburse, P.PayrollReports, P.PayrollSettings,
    P.ExpensesApprove,
    P.TicketsManage,
    P.AnnouncementsPublish, P.MeetingsViewAll,
    P.OrgManage, P.AuditView,
  ],

  // Business Development Manager — leads the business-development team.
  BDM: [...EVERY_EMPLOYEE, ...LINE_MANAGER, P.ProjectsView, P.TasksManage],
  BDE: [...STAFF],
  MARKETING: [...STAFF],
  DIGITAL_MARKETING: [...STAFF],
  SALES: [...STAFF],

  EMPLOYEE: [...STAFF],
};

export const ROLE_LABELS: Record<Role, { label: string; scope: string; rank: number }> = {
  SUPER_ADMIN: { label: 'Super Admin', scope: 'Platform-level administration; registers companies and their CEO', rank: 1 },
  CEO: { label: 'CEO', scope: 'Full company visibility; final approver for payroll; creates CFO, COO, CTO and CIO logins', rank: 2 },
  CFO: { label: 'CFO', scope: 'Payroll approval, cost reports and expense sign-off', rank: 3 },
  COO: { label: 'COO', scope: 'Day-to-day operations; creates HR Manager logins', rank: 4 },
  CTO: { label: 'CTO', scope: 'Engineering, projects, tasks and the IT helpdesk', rank: 5 },
  CIO: { label: 'CIO', scope: 'IT systems, the helpdesk and information governance', rank: 6 },
  HR_MANAGER: { label: 'HR Manager', scope: 'Complete HR operations — people, attendance, leave, payroll; creates staff logins', rank: 7 },
  PROJECT_MANAGER: { label: 'Project Manager', scope: 'Projects, task assignment and the project team', rank: 8 },
  PROJECT_LEAD: { label: 'Project Lead', scope: 'Delivery on assigned projects: task assignment and the project team', rank: 9 },
  TEAM_LEAD: { label: 'Team Lead', scope: 'Their team’s tasks, attendance and first-level leave approval', rank: 10 },
  BDM: { label: 'BDM', scope: 'Business Development Manager — leads the business-development team', rank: 11 },
  BDE: { label: 'BDE', scope: 'Business Development Executive — self-service portal', rank: 12 },
  MARKETING: { label: 'Marketing', scope: 'Marketing team — self-service portal', rank: 13 },
  DIGITAL_MARKETING: { label: 'Digital Marketing', scope: 'Digital marketing team — self-service portal', rank: 14 },
  SALES: { label: 'Sales', scope: 'Sales team — self-service portal', rank: 15 },
  PRODUCTION_OFFICER: { label: 'Production Officer', scope: 'Production floor: staff, shifts, tasks and facility tickets', rank: 16 },
  EMPLOYEE: { label: 'Employee', scope: 'Self-service portal for day-to-day work', rank: 17 },
};

/** Company roles, most senior first. */
export const COMPANY_ROLES = (Object.keys(ROLE_LABELS) as Role[]).filter((r) => r !== 'SUPER_ADMIN').sort((a, b) => ROLE_LABELS[a].rank - ROLE_LABELS[b].rank);

/**
 * Who creates whose login. Creating a login also lets you reset its password and move a
 * person between the roles you create. Everyone else is refused.
 *   Super Admin → CEO (with the company) · CEO → CFO, COO, CTO, CIO · COO → HR Manager ·
 *   HR Manager → everyone below management.
 */
export const CREATES_LOGINS_FOR: Partial<Record<Role, Role[]>> = {
  SUPER_ADMIN: ['CEO'],
  CEO: ['CFO', 'COO', 'CTO', 'CIO'],
  COO: ['HR_MANAGER'],
  HR_MANAGER: ['PROJECT_MANAGER', 'PROJECT_LEAD', 'TEAM_LEAD', 'BDM', 'BDE', 'MARKETING', 'DIGITAL_MARKETING', 'SALES', 'PRODUCTION_OFFICER', 'EMPLOYEE'],
};

export function canCreateLogin(actor: Role | null | undefined, target: Role | null | undefined): boolean {
  return !!actor && !!target && (CREATES_LOGINS_FOR[actor] ?? []).includes(target);
}

/** True when `actor` creates this kind of login, or creates the people who do (CEO → COO → HR Manager → staff). */
function oversees(actor: Role, target: Role): boolean {
  return (CREATES_LOGINS_FOR[actor] ?? []).some((r) => r === target || oversees(r, target));
}

/**
 * Whoever creates a kind of login is the one who moves people into or out of that role.
 * The other role must still be somewhere below them, so nobody can hand out a role above their own reach.
 */
export function canChangeRole(actor: Role | null | undefined, from: Role, to: Role): boolean {
  if (!actor || !oversees(actor, from) || !oversees(actor, to)) return false;
  return canCreateLogin(actor, from) || canCreateLogin(actor, to);
}

/** Leadership logins shown to the Super Admin on a company's page. */
export const LEADERSHIP_ROLES = ['CEO', 'CFO', 'COO', 'CTO', 'CIO', 'HR_MANAGER'] as const satisfies readonly Role[];

/** "Management" in reports: leadership plus the people who run projects and teams. */
export const MANAGEMENT_ROLES: readonly Role[] = [...LEADERSHIP_ROLES, 'PROJECT_MANAGER', 'PROJECT_LEAD', 'TEAM_LEAD', 'BDM'];

/** Read department-only announcements of every department; other people see their own department's. */
export const SEES_ALL_ANNOUNCEMENTS: readonly Role[] = ['CEO', 'CFO', 'COO', 'HR_MANAGER'];

/** Roles holding any of the given permissions — used to route approvals and alerts. */
export function rolesWith(...perms: Permission[]): Role[] {
  return (Object.keys(ROLE_PERMISSIONS) as Role[]).filter((r) => perms.some((p) => ROLE_PERMISSIONS[r].includes(p)));
}

/** Permissions HR can grant to an individual on top of their role. */
export const GRANTABLE_PERMISSIONS: Permission[] = [P.AnnouncementsPublish];

export function permissionsFor(role: Role, extra: readonly string[] = []): Set<string> {
  const granted = extra.filter((p) => (GRANTABLE_PERMISSIONS as string[]).includes(p));
  return new Set([...ROLE_PERMISSIONS[role], ...granted]);
}
