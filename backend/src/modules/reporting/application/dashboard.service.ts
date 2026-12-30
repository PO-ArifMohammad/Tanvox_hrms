import { Injectable } from '@nestjs/common';
import { addDays, averageOf, fullName, isoDate, monthRange, P, periodOf, PrismaService, RequestContext, todayIn, TtlCache, type Permission } from '../../../shared';
import { announcementAudience, notExpired } from '../../announcements';
import { EmployeesFacade } from '../../employees';
import { MONTHS } from '../../payroll';
import { PlatformFacade } from '../../platform';
import { PlatformAnalyticsService } from './platform-analytics.service';

/** How old the company-wide figures may be. Personal figures and approvals are always live. */
const SHARED_FOR_MS = 20_000;
const BIRTHDAY_DAYS = 14;

interface Widget { key: string; show: boolean; load: () => Promise<unknown> }

/** The next date, within the coming days, on which this birthday falls. */
function upcomingBirthday(born: Date, today: Date): Date | null {
  const days = Array.from({ length: BIRTHDAY_DAYS }, (_, i) => addDays(today, i));
  return days.find((day) => day.getUTCMonth() === born.getUTCMonth() && day.getUTCDate() === born.getUTCDate()) ?? null;
}

/**
 * Read-model for dashboards. Reporting is the one module allowed to query across other
 * modules' tables, strictly read-only, to assemble role-specific overviews in one round-trip.
 */
@Injectable()
export class DashboardService {
  private readonly shared = new TtlCache<unknown>(SHARED_FOR_MS);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContext,
    private readonly platform: PlatformFacade,
    private readonly employees: EmployeesFacade,
    private readonly analytics: PlatformAnalyticsService,
  ) {}

  async dashboard() {
    const actor = this.ctx.actor;
    if (actor.role === 'SUPER_ADMIN') {
      return { role: actor.role, platform: await this.shared.get('platform', () => this.analytics.overview()) };
    }

    const company = await this.platform.company(this.ctx.companyId);
    const today = todayIn(company.timezone);
    const enabled = this.widgets(today, company.plan.modules).filter((w) => w.show);
    const values = await Promise.all(enabled.map((w) => w.load()));
    return { role: actor.role, today: isoDate(today), ...Object.fromEntries(enabled.map((w, i) => [w.key, values[i]])) };
  }

  /** Every widget, who sees it and how it is loaded. They load at the same time. */
  private widgets(today: Date, modules: string[]): Widget[] {
    const has = (module: string, permission: Permission) => modules.includes(module) && this.ctx.can(permission);
    return [
      { key: 'me', show: true, load: () => this.personal(today, modules) },
      { key: 'approvals', show: true, load: () => this.approvals() },
      { key: 'announcements', show: modules.includes('announcements'), load: () => this.announcements() },
      { key: 'people', show: this.ctx.can(P.EmployeesView), load: () => this.forCompany('people', () => this.people(today)) },
      { key: 'attendanceToday', show: this.ctx.can(P.AttendanceAll) || this.ctx.can(P.AttendanceTeam), load: () => this.attendanceToday(today) },
      { key: 'payroll', show: has('payroll', P.PayrollView), load: () => this.forCompany('payroll', () => this.payroll(today)) },
      { key: 'projects', show: has('projects', P.ProjectsView), load: () => this.forCompany('projects', () => this.projects(today)) },
      { key: 'tasks', show: has('tasks', P.TasksManage), load: () => this.forCompany('tasks', () => this.taskStats()) },
      { key: 'tickets', show: has('tickets', P.TicketsManage), load: () => this.forCompany('tickets', () => this.ticketStats()) },
    ];
  }

  /** Company-wide figures are the same for everyone allowed to see them, so they are worked out once and shared briefly. */
  private forCompany<T>(widget: string, load: () => Promise<T>): Promise<T> {
    return this.shared.get(`${this.ctx.companyId}:${widget}`, load) as Promise<T>;
  }

  private announcements() {
    return this.prisma.db.announcement.findMany({
      where: { AND: [notExpired(), announcementAudience(this.ctx.actor)] },
      orderBy: [{ pinned: 'desc' }, { publishedAt: 'desc' }], take: 4,
      select: { id: true, title: true, pinned: true, publishedAt: true, authorName: true },
    });
  }

  private async personal(today: Date, modules: string[]) {
    const employeeId = this.ctx.actor.employeeId;
    if (!employeeId) return null;
    const { start, end } = monthRange(today.getUTCFullYear(), today.getUTCMonth() + 1);
    const leavePeriod = periodOf(today, (await this.platform.policy(this.ctx.companyId)).fyStartMonth).key;
    const [todayRecord, monthRecords, balances, openTasks, lastPayslip, meetings] = await Promise.all([
      this.prisma.db.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId, date: today } } }),
      this.prisma.db.attendanceRecord.aggregate({ where: { employeeId, date: { gte: start, lte: end } }, _sum: { workMinutes: true }, _count: { checkIn: true } }),
      modules.includes('leave')
        ? this.prisma.db.leaveBalance.findMany({ where: { employeeId, period: leavePeriod, leaveType: { isActive: true, unlimited: false } }, include: { leaveType: { select: { code: true, name: true } } } })
        : [],
      modules.includes('tasks')
        ? this.prisma.db.task.findMany({ where: { assigneeId: employeeId, status: { not: 'COMPLETED' } }, orderBy: { dueDate: 'asc' }, take: 5, select: { id: true, code: true, title: true, status: true, dueDate: true, priority: true } })
        : [],
      modules.includes('payroll')
        ? this.prisma.db.payslip.findFirst({ where: { employeeId, run: { status: 'DISBURSED' } }, orderBy: [{ year: 'desc' }, { month: 'desc' }], select: { id: true, year: true, month: true, net: true } })
        : null,
      modules.includes('meetings')
        ? this.prisma.db.meeting.findMany({
            where: { status: 'SCHEDULED', endAt: { gte: new Date() }, OR: [{ hostId: employeeId }, { participants: { some: { employeeId } } }] },
            orderBy: { startAt: 'asc' }, take: 3, select: { id: true, title: true, startAt: true, endAt: true, meetingUrl: true },
          })
        : [],
    ]);
    return {
      attendance: todayRecord ? { status: todayRecord.status, checkIn: todayRecord.checkIn, checkOut: todayRecord.checkOut } : null,
      monthHours: Math.round((monthRecords._sum.workMinutes ?? 0) / 60),
      monthDaysWorked: monthRecords._count.checkIn,
      leave: balances.map((b) => ({ code: b.leaveType.code, name: b.leaveType.name, available: Math.round((b.allocated + b.carriedForward + b.adjusted - b.used - b.pending) * 10) / 10 })),
      openTasks,
      lastPayslip: lastPayslip ? { ...lastPayslip, label: `${MONTHS[lastPayslip.month - 1]} ${lastPayslip.year}` } : null,
      meetings,
    };
  }

  /** Counts of things waiting on this user. */
  private async approvals() {
    const me = this.ctx.actor.employeeId;
    const notMine = me ? { employeeId: { not: me } } : {};
    const db = this.prisma.db;
    const counters: Array<[key: string, count: (() => Promise<number>) | null]> = [
      ['leave', this.pendingLeave(me, notMine)],
      ['regularizations', this.pendingCorrections(me)],
      ['expenses', this.ctx.can(P.ExpensesApprove) ? () => db.expenseClaim.count({ where: { status: 'PENDING', ...notMine } }) : null],
      ['payroll', this.ctx.can(P.PayrollApprove) ? () => db.payrollRun.count({ where: { status: 'PROCESSED' } }) : null],
      ['payrollToDisburse', this.ctx.can(P.PayrollDisburse) ? () => db.payrollRun.count({ where: { status: 'APPROVED' } }) : null],
    ];
    const counted = await Promise.all(counters.map(async ([key, count]) => (count ? [[key, await count()] as const] : [])));
    return Object.fromEntries(counted.flat());
  }

  private pendingLeave(me: string | null, notMine: { employeeId?: { not: string } }) {
    if (this.ctx.can(P.LeaveApproveHr)) return () => this.prisma.db.leaveRequest.count({ where: { status: 'PENDING', ...notMine } });
    if (this.ctx.can(P.LeaveApproveTeam) && me) return () => this.prisma.db.leaveRequest.count({ where: { status: 'PENDING', stage: 'MANAGER_REVIEW', managerId: me } });
    return null;
  }

  private pendingCorrections(me: string | null) {
    if (this.ctx.can(P.AttendanceManage)) return () => this.prisma.db.regularizationRequest.count({ where: { status: 'PENDING' } });
    if (!this.ctx.can(P.AttendanceTeam) || !me) return null;
    return async () => {
      const team = await this.employees.reportIds(this.ctx.companyId, me);
      return this.prisma.db.regularizationRequest.count({ where: { status: 'PENDING', employeeId: { in: team } } });
    };
  }

  private async people(today: Date) {
    const monthStart = monthRange(today.getUTCFullYear(), today.getUTCMonth() + 1).start;
    const [headcount, byDept, joiners, exits, birthdaysRaw, depts] = await Promise.all([
      this.prisma.db.employee.count({ where: { status: 'ACTIVE' } }),
      this.prisma.db.employee.groupBy({ by: ['departmentId'], where: { status: 'ACTIVE' }, _count: true }),
      this.prisma.db.employee.count({ where: { joinedOn: { gte: monthStart } } }),
      this.prisma.db.employee.count({ where: { status: 'EXITED', exitedOn: { gte: monthStart } } }),
      this.prisma.db.employee.findMany({ where: { status: 'ACTIVE', dateOfBirth: { not: null } }, select: { id: true, firstName: true, lastName: true, dateOfBirth: true } }),
      this.prisma.db.department.findMany({ select: { id: true, name: true } }),
    ]);
    const name = new Map(depts.map((d) => [d.id, d.name]));
    const birthdays = birthdaysRaw
      .map((e) => ({ id: e.id, name: fullName(e), date: upcomingBirthday(e.dateOfBirth!, today) }))
      .filter((b) => b.date)
      .sort((a, b) => a.date!.getTime() - b.date!.getTime());
    return {
      headcount,
      byDepartment: byDept.map((d) => ({ department: name.get(d.departmentId) ?? '—', count: d._count })).sort((a, b) => b.count - a.count),
      joinersThisMonth: joiners,
      exitsThisMonth: exits,
      upcomingBirthdays: birthdays,
    };
  }

  private async attendanceToday(today: Date) {
    if (this.ctx.can(P.AttendanceAll)) return this.forCompany('attendance', () => this.attendanceOf(today, null));
    return this.attendanceOf(today, await this.employees.reportIds(this.ctx.companyId, this.ctx.employeeId));
  }

  private async attendanceOf(today: Date, scope: string[] | null) {
    const where = { status: 'ACTIVE' as const, joinedOn: { lte: today }, ...(scope ? { id: { in: scope } } : {}) };
    const [total, records] = await Promise.all([
      this.prisma.db.employee.count({ where }),
      this.prisma.db.attendanceRecord.groupBy({ by: ['status'], where: { date: today, ...(scope ? { employeeId: { in: scope } } : {}) }, _count: true }),
    ]);
    const c = Object.fromEntries(records.map((r) => [r.status, r._count])) as Record<string, number>;
    const present = (c.PRESENT ?? 0) + (c.LATE ?? 0) + (c.HALF_DAY ?? 0) + (c.WORK_FROM_HOME ?? 0);
    return { total, present, late: c.LATE ?? 0, onLeave: c.ON_LEAVE ?? 0, wfh: c.WORK_FROM_HOME ?? 0, notIn: Math.max(0, total - present - (c.ON_LEAVE ?? 0)) };
  }

  private async payroll(today: Date) {
    const runs = await this.prisma.db.payrollRun.findMany({ orderBy: [{ year: 'desc' }, { month: 'desc' }], take: 6 });
    const current = runs.find((r) => r.year === today.getUTCFullYear() && r.month === today.getUTCMonth() + 1) ?? null;
    const lastDisbursed = runs.find((r) => r.status === 'DISBURSED') ?? null;
    return {
      currentMonth: { label: `${MONTHS[today.getUTCMonth()]} ${today.getUTCFullYear()}`, run: current },
      lastDisbursed: lastDisbursed ? { ...lastDisbursed, label: `${MONTHS[lastDisbursed.month - 1]} ${lastDisbursed.year}` } : null,
      trend: [...runs].reverse().filter((r) => r.status !== 'DRAFT').map((r) => ({ label: `${MONTHS[r.month - 1].slice(0, 3)} ${String(r.year).slice(2)}`, net: r.totalNet, gross: r.totalGross })),
    };
  }

  private async projects(today: Date) {
    const projects = await this.prisma.db.project.findMany({
      where: { status: { not: 'COMPLETED' } },
      include: { lead: { select: { firstName: true, lastName: true } }, tasks: { select: { status: true, progress: true } } },
      orderBy: { deadline: 'asc' },
      take: 8,
    });
    return projects.map((p) => {
      const progress = p.progressOverride ?? averageOf(p.tasks, (t) => (t.status === 'COMPLETED' ? 100 : t.progress));
      const status = p.deadline < today && p.status !== 'ON_HOLD' ? 'DELAYED' : p.status;
      return { id: p.id, code: p.code, name: p.name, lead: fullName(p.lead), deadline: p.deadline, progress, status };
    });
  }

  private async taskStats() {
    const rows = await this.prisma.db.task.groupBy({ by: ['status'], _count: true });
    return Object.fromEntries(rows.map((r) => [r.status, r._count]));
  }

  private async ticketStats() {
    const [byStatus, overdue] = await Promise.all([
      this.prisma.db.ticket.groupBy({ by: ['status'], _count: true }),
      this.prisma.db.ticket.count({ where: { status: { notIn: ['RESOLVED', 'CLOSED'] }, dueAt: { lt: new Date() } } }),
    ]);
    return { byStatus: Object.fromEntries(byStatus.map((r) => [r.status, r._count])), overdue };
  }
}
