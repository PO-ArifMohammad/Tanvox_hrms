import { P, type Permission } from './permissions';

/**
 * Feature modules a subscription plan can unlock. "Core" features (dashboard, employees,
 * settings, profile, notifications) are always available to every company.
 */
export const PLAN_MODULES = [
  'attendance', 'leave', 'payroll', 'expenses', 'projects', 'tasks', 'tickets', 'announcements', 'meetings',
] as const;
export type PlanModule = (typeof PLAN_MODULES)[number];

interface NavEntry {
  /** Any one of these permissions grants the screen */
  anyOf: Permission[];
  /** Plan module required (omit for core screens) */
  planModule?: PlanModule;
}

/** Navigation keys used by the frontend router and sidebar. */
export const NAV: Record<string, NavEntry> = {
  dashboard: { anyOf: [] },
  companies: { anyOf: [P.PlatformCompanies] },
  subscriptions: { anyOf: [P.PlatformPlans] },
  permissions: { anyOf: [P.PlatformCompanies] },
  'system-analytics': { anyOf: [P.PlatformAnalytics] },
  employees: { anyOf: [P.EmployeesView] },
  team: { anyOf: [P.TeamView] },
  attendance: { anyOf: [P.AttendanceSelf], planModule: 'attendance' },
  leave: { anyOf: [P.LeaveSelf], planModule: 'leave' },
  payroll: { anyOf: [P.PayrollView], planModule: 'payroll' },
  payslip: { anyOf: [P.PayslipSelf], planModule: 'payroll' },
  'payroll-reports': { anyOf: [P.PayrollReports], planModule: 'payroll' },
  expenses: { anyOf: [P.ExpensesSelf], planModule: 'expenses' },
  projects: { anyOf: [P.ProjectsView], planModule: 'projects' },
  tasks: { anyOf: [P.TasksSelf], planModule: 'tasks' },
  tickets: { anyOf: [P.TicketsSelf], planModule: 'tickets' },
  announcements: { anyOf: [P.AnnouncementsView], planModule: 'announcements' },
  meetings: { anyOf: [P.MeetingsSelf], planModule: 'meetings' },
  settings: { anyOf: [P.OrgManage] },
  'audit-log': { anyOf: [P.AuditView, P.PlatformAudit] },
};

export function navFor(permissions: ReadonlySet<string>, planModules: readonly string[] | null): string[] {
  return Object.entries(NAV)
    .filter(([, entry]) => entry.anyOf.length === 0 || entry.anyOf.some((p) => permissions.has(p)))
    .filter(([, entry]) => !entry.planModule || planModules === null || planModules.includes(entry.planModule))
    .map(([key]) => key);
}
