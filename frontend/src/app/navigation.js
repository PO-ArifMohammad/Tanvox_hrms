import {
  BarChart3, Building2, CalendarDays, Clock, FileText, FolderKanban, LayoutGrid, ListChecks, Megaphone, Receipt,
  ScrollText, Settings, ShieldCheck, Ticket, Users, UsersRound, Video, Wallet,
} from 'lucide-react';

/** Keys match the `nav` list returned by /auth/me (backend shared/auth/modules.ts). */
export const NAV_ITEMS = {
  dashboard: { label: 'Dashboard', path: '/dashboard', icon: LayoutGrid, section: 'Overview' },
  companies: { label: 'Companies', path: '/companies', icon: Building2, section: 'Platform' },
  subscriptions: { label: 'Subscription Plans', path: '/subscriptions', icon: Wallet, section: 'Platform' },
  permissions: { label: 'Roles & Permissions', path: '/permissions', icon: ShieldCheck, section: 'Platform' },
  'system-analytics': { label: 'System Analytics', path: '/system-analytics', icon: BarChart3, section: 'Platform' },
  employees: { label: 'Employees', path: '/employees', icon: Users, section: 'People' },
  team: { label: 'My Team', path: '/team', icon: UsersRound, section: 'People' },
  attendance: { label: 'Attendance', path: '/attendance', icon: Clock, section: 'People' },
  leave: { label: 'Leave', path: '/leave', icon: CalendarDays, section: 'People' },
  payroll: { label: 'Payroll', path: '/payroll', icon: Wallet, section: 'Pay' },
  payslip: { label: 'My Payslips', path: '/payslip', icon: FileText, section: 'Pay' },
  'payroll-reports': { label: 'Payroll Reports', path: '/payroll-reports', icon: BarChart3, section: 'Pay' },
  expenses: { label: 'Expenses', path: '/expenses', icon: Receipt, section: 'Pay' },
  projects: { label: 'Projects', path: '/projects', icon: FolderKanban, section: 'Work' },
  tasks: { label: 'Tasks', path: '/tasks', icon: ListChecks, section: 'Work' },
  tickets: { label: 'Tickets', path: '/tickets', icon: Ticket, section: 'Work' },
  announcements: { label: 'Announcements', path: '/announcements', icon: Megaphone, section: 'Communication' },
  meetings: { label: 'Meetings', path: '/meetings', icon: Video, section: 'Communication' },
  settings: { label: 'Company Settings', path: '/settings', icon: Settings, section: 'Admin' },
  'audit-log': { label: 'Audit Log', path: '/audit-log', icon: ScrollText, section: 'Admin' },
};
