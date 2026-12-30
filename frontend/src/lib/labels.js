/** Human labels and stamp tones for API enum values. */
const LABELS = {
  ACTIVE: 'Active', INACTIVE: 'Inactive', EXITED: 'Exited', TRIAL: 'Trial', SUSPENDED: 'Suspended',
  PRESENT: 'Present', LATE: 'Late', HALF_DAY: 'Half Day', ABSENT: 'Absent', ON_LEAVE: 'On Leave', WORK_FROM_HOME: 'WFH',
  HOLIDAY: 'Holiday', WEEKLY_OFF: 'Weekly Off', NOT_CHECKED_IN: 'Not In', UPCOMING: 'Upcoming',
  PENDING: 'Pending', APPROVED: 'Approved', REJECTED: 'Rejected', CANCELLED: 'Cancelled', REIMBURSED: 'Reimbursed',
  MANAGER_REVIEW: 'Manager Review', HR_REVIEW: 'HR Review', CLOSED: 'Closed',
  DRAFT: 'Draft', PROCESSED: 'Processed', DISBURSED: 'Disbursed',
  PLANNING: 'Planning', ON_TRACK: 'On Track', AT_RISK: 'At Risk', DELAYED: 'Delayed', ON_HOLD: 'On Hold', COMPLETED: 'Completed',
  TODO: 'To Do', IN_PROGRESS: 'In Progress', OPEN: 'Open', RESOLVED: 'Resolved',
  LOW: 'Low', MEDIUM: 'Medium', HIGH: 'High', CRITICAL: 'Critical',
  SCHEDULED: 'Scheduled', ACCEPTED: 'Accepted', DECLINED: 'Declined',
  FULL_TIME: 'Full-time', CONTRACT: 'Contract', INTERN: 'Intern',
  GENERAL: 'General Shift', A: 'A Shift', B: 'B Shift', NIGHT: 'Night Shift', OLD: 'Old regime', NEW: 'New regime',
  SUPER_ADMIN: 'Super Admin', CEO: 'CEO', CFO: 'CFO', COO: 'COO', CTO: 'CTO', CIO: 'CIO', PROJECT_MANAGER: 'Project Manager', PROJECT_LEAD: 'Project Lead',
  TEAM_LEAD: 'Team Lead', PRODUCTION_OFFICER: 'Production Officer', HR_MANAGER: 'HR Manager', EMPLOYEE: 'Employee',
  BDM: 'BDM (Business Development Manager)', BDE: 'BDE (Business Development Executive)', MARKETING: 'Marketing', DIGITAL_MARKETING: 'Digital Marketing', SALES: 'Sales',
};

const TONES = {
  approved: ['ACTIVE', 'PRESENT', 'APPROVED', 'DISBURSED', 'ON_TRACK', 'RESOLVED', 'CLOSED', 'COMPLETED', 'ACCEPTED', 'REIMBURSED', 'WORK_FROM_HOME'],
  ochre: ['PENDING', 'MANAGER_REVIEW', 'HR_REVIEW', 'PROCESSED', 'IN_PROGRESS', 'TODO', 'TRIAL', 'OPEN', 'SCHEDULED', 'PLANNING', 'HALF_DAY', 'DRAFT', 'MEDIUM'],
  clay: ['REJECTED', 'DELAYED', 'AT_RISK', 'CRITICAL', 'SUSPENDED', 'HIGH', 'ABSENT', 'DECLINED', 'EXITED'],
  slate: ['LATE', 'INACTIVE', 'ON_LEAVE', 'LOW', 'CANCELLED', 'ON_HOLD', 'HOLIDAY', 'WEEKLY_OFF', 'NOT_CHECKED_IN', 'UPCOMING'],
};
const TONE_OF = Object.fromEntries(Object.entries(TONES).flatMap(([tone, keys]) => keys.map((k) => [k, tone])));

export const label = (v) => LABELS[v] ?? (v ? String(v).replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase()) : '—');
export const tone = (v) => TONE_OF[v] ?? 'slate';
export const options = (values) => values.map((v) => ({ value: v, label: label(v) }));

/** Company roles, most senior first (mirrors COMPANY_ROLES on the API). */
export const ROLES = ['CEO', 'CFO', 'COO', 'CTO', 'CIO', 'HR_MANAGER', 'PROJECT_MANAGER', 'PROJECT_LEAD', 'TEAM_LEAD', 'BDM', 'BDE', 'MARKETING', 'DIGITAL_MARKETING', 'SALES', 'PRODUCTION_OFFICER', 'EMPLOYEE'];
/** Who creates whose login (mirrors CREATES_LOGINS_FOR on the API). */
export const CREATES_LOGINS_FOR = {
  SUPER_ADMIN: ['CEO'],
  CEO: ['CFO', 'COO', 'CTO', 'CIO'],
  COO: ['HR_MANAGER'],
  HR_MANAGER: ['PROJECT_MANAGER', 'PROJECT_LEAD', 'TEAM_LEAD', 'BDM', 'BDE', 'MARKETING', 'DIGITAL_MARKETING', 'SALES', 'PRODUCTION_OFFICER', 'EMPLOYEE'],
};
export const creatableRoles = (myRole) => CREATES_LOGINS_FOR[myRole] ?? [];
export const canCreateLogin = (myRole, role) => creatableRoles(myRole).includes(role);
const oversees = (actor, target) => creatableRoles(actor).some((r) => r === target || oversees(r, target));
/** Roles you may move someone to from their present role (mirrors canChangeRole on the API). */
export const rolesToMoveTo = (myRole, from) => ROLES.filter((to) => to !== from && oversees(myRole, from) && oversees(myRole, to) && (canCreateLogin(myRole, from) || canCreateLogin(myRole, to)));
/** Designation picked automatically when a role is chosen (if the company has it). */
export const ROLE_DESIGNATION = {
  CEO: 'Chief Executive Officer', CFO: 'Chief Financial Officer', COO: 'Chief Operating Officer', CTO: 'Chief Technology Officer', CIO: 'Chief Information Officer',
  HR_MANAGER: 'HR Manager', PROJECT_MANAGER: 'Project Manager', PROJECT_LEAD: 'Project Lead', TEAM_LEAD: 'Team Lead', PRODUCTION_OFFICER: 'Production Officer',
  BDM: 'Business Development Manager', BDE: 'Business Development Executive', MARKETING: 'Marketing Executive', DIGITAL_MARKETING: 'Digital Marketing Executive', SALES: 'Sales Executive',
};
/** Roles that can post announcements without being granted it (mirrors ROLE_PERMISSIONS). */
export const ROLES_THAT_PUBLISH = ['CEO', 'CFO', 'COO', 'CTO', 'CIO', 'HR_MANAGER', 'PROJECT_MANAGER', 'TEAM_LEAD', 'PRODUCTION_OFFICER'];

/** Work shifts (mirrors SHIFTS in backend/src/shared/utils/shifts.ts). */
export const SHIFTS = [
  { value: 'GENERAL', label: 'General Shift · company working hours' },
  { value: 'A', label: 'A Shift · 6:00 AM – 3:00 PM' },
  { value: 'B', label: 'B Shift · 3:00 PM – 11:00 PM' },
  { value: 'NIGHT', label: 'Night Shift · 11:00 PM – 8:00 AM' },
];
export const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'DELAYED', 'COMPLETED'];
export const TICKET_STATUSES = ['OPEN', 'IN_PROGRESS', 'PENDING', 'RESOLVED', 'CLOSED'];
export const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
export const PROJECT_STATUSES = ['PLANNING', 'ON_TRACK', 'AT_RISK', 'DELAYED', 'ON_HOLD', 'COMPLETED'];

/** Must match INDIAN_STATES in backend/src/modules/platform/api/platform.dto.ts */
export const INDIAN_STATES = [
  ['AP', 'Andhra Pradesh'], ['AS', 'Assam'], ['BR', 'Bihar'], ['CG', 'Chhattisgarh'], ['DL', 'Delhi'], ['GA', 'Goa'],
  ['GJ', 'Gujarat'], ['HR', 'Haryana'], ['HP', 'Himachal Pradesh'], ['JH', 'Jharkhand'], ['KA', 'Karnataka'], ['KL', 'Kerala'],
  ['MP', 'Madhya Pradesh'], ['MH', 'Maharashtra'], ['MN', 'Manipur'], ['ML', 'Meghalaya'], ['MZ', 'Mizoram'], ['NL', 'Nagaland'],
  ['OD', 'Odisha'], ['PB', 'Punjab'], ['PY', 'Puducherry'], ['RJ', 'Rajasthan'], ['SK', 'Sikkim'], ['TN', 'Tamil Nadu'],
  ['TS', 'Telangana'], ['TR', 'Tripura'], ['UP', 'Uttar Pradesh'], ['UK', 'Uttarakhand'], ['WB', 'West Bengal'],
];
