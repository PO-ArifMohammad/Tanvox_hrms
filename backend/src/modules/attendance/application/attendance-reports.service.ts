import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client';
import { dateOnly, eachDay, fullName, groupBy, indexBy, isoDate, MANAGEMENT_ROLES, monthRange, PrismaService, RequestContext, SHIFTS, toCsv, todayIn } from '../../../shared';
import { EmployeesFacade } from '../../employees';
import { LeaveFacade } from '../../leave';
import { OrganizationFacade } from '../../organization';
import { formatMinutes } from '../domain/attendance-rules';
import { dayStatus, summariseDays, summariseTeamDay } from '../domain/day-status';
import { AttendancePolicyService } from './attendance-policy.service';
import { punchTimes } from './attendance.view';

export type ReportGroup = 'employees' | 'management';

/** Read-only views: one person's month, a team's day and the monthly register. */
@Injectable()
export class AttendanceReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContext,
    private readonly org: OrganizationFacade,
    private readonly employees: EmployeesFacade,
    private readonly leave: LeaveFacade,
    private readonly policies: AttendancePolicyService,
  ) {}

  myMonth(year: number, month: number) {
    return this.employeeMonth(this.ctx.employeeId, year, month);
  }

  async employeeMonth(employeeId: string, year: number, month: number) {
    await this.policies.assertCanView(employeeId);
    const companyId = this.ctx.companyId;
    const { start, end } = monthRange(year, month);
    const [policy, calendar, employee, records, leaveDays] = await Promise.all([
      this.org.policy(companyId),
      this.org.calendar(companyId, start, end),
      this.employees.get(companyId, employeeId),
      this.prisma.db.attendanceRecord.findMany({ where: { employeeId, date: { gte: start, lte: end } } }),
      this.leave.approvedLeaveDays(companyId, [employeeId], start, end),
    ]);
    const today = todayIn(policy.timezone);
    const recordOn = indexBy(records, (r) => isoDate(r.date));
    const leave = leaveDays.get(employeeId);
    const days = eachDay(start, end).map((d) => {
      const date = isoDate(d);
      const r = recordOn.get(date);
      return {
        date,
        status: dayStatus(d, r?.status, calendar, today, employee),
        holiday: calendar.holidayName(d) ?? null,
        ...punchTimes(r, policy.timezone),
        workMinutes: r?.workMinutes ?? 0,
        hours: formatMinutes(r?.workMinutes ?? 0),
        source: r?.source ?? null,
        halfDayLeave: leave?.get(date)?.fraction === 0.5,
      };
    });
    return { employee: { id: employee.id, code: employee.code, name: fullName(employee) }, year, month, days, summary: summariseDays(days) };
  }

  /** One row per visible employee for a date, with stored or derived status. */
  async daily(dateIso?: string, departmentId?: string) {
    const companyId = this.ctx.companyId;
    const [policy, scope] = await Promise.all([this.org.policy(companyId), this.policies.visibleEmployees()]);
    const today = todayIn(policy.timezone);
    const day = dateIso ? dateOnly(dateIso) : today;
    const [calendar, employees, records] = await Promise.all([
      this.org.calendar(companyId, day, day),
      this.prisma.db.employee.findMany({
        where: { status: 'ACTIVE', joinedOn: { lte: day }, ...(scope ? { id: { in: scope } } : {}), ...(departmentId ? { departmentId } : {}) },
        select: { id: true, code: true, firstName: true, lastName: true, joinedOn: true, exitedOn: true, department: { select: { name: true } } },
        orderBy: { firstName: 'asc' },
      }),
      this.prisma.db.attendanceRecord.findMany({ where: { date: day, ...(scope ? { employeeId: { in: scope } } : {}) } }),
    ]);
    const recordOf = indexBy(records, (r) => r.employeeId);
    const rows = employees.map((e) => {
      const r = recordOf.get(e.id);
      return {
        employeeId: e.id, code: e.code, name: fullName(e), department: e.department.name,
        status: dayStatus(day, r?.status, calendar, today, e),
        ...punchTimes(r, policy.timezone),
        hours: formatMinutes(r?.workMinutes ?? 0),
        workMinutes: r?.workMinutes ?? 0,
        breakMinutes: Math.floor((r?.breakSeconds ?? 0) / 60),
        onBreak: !!r?.breakStartedAt && !r.checkOut,
      };
    });
    return { date: isoDate(day), isWorkingDay: calendar.isWorkingDay(day), holiday: calendar.holidayName(day) ?? null, rows, stats: summariseTeamDay(rows) };
  }

  /** Monthly summary per employee — the attendance register. */
  async monthlyReport(year: number, month: number, group?: ReportGroup) {
    const companyId = this.ctx.companyId;
    const { start, end } = monthRange(year, month);
    const scope = await this.policies.visibleEmployees();
    const [policy, calendar, employees, records] = await Promise.all([
      this.org.policy(companyId),
      this.org.calendar(companyId, start, end),
      this.prisma.db.employee.findMany({
        where: {
          joinedOn: { lte: end }, OR: [{ exitedOn: null }, { exitedOn: { gte: start } }], status: { not: 'INACTIVE' },
          ...(scope ? { id: { in: scope } } : {}), ...this.groupFilter(group),
        },
        select: { id: true, code: true, firstName: true, lastName: true, joinedOn: true, exitedOn: true, shift: true, department: { select: { name: true } }, designation: { select: { name: true } }, user: { select: { role: true } } },
        orderBy: { code: 'asc' },
      }),
      this.prisma.db.attendanceRecord.findMany({ where: { date: { gte: start, lte: end }, ...(scope ? { employeeId: { in: scope } } : {}) } }),
    ]);
    const today = todayIn(policy.timezone);
    const monthDays = eachDay(start, end).map((day) => ({ day, date: isoDate(day) }));
    const recordsOf = groupBy(records, (r) => r.employeeId);
    const rows = employees.map((e) => {
      const recordOn = indexBy(recordsOf.get(e.id) ?? [], (r) => isoDate(r.date));
      const days = monthDays.map(({ day, date }) => {
        const r = recordOn.get(date);
        return { date, status: dayStatus(day, r?.status, calendar, today, e), workMinutes: r?.workMinutes ?? 0, ...punchTimes(r, policy.timezone) };
      });
      return {
        employeeId: e.id, code: e.code, name: fullName(e), department: e.department.name, designation: e.designation.name,
        role: e.user?.role ?? null, shift: e.shift, ...summariseDays(days), days,
      };
    });
    return { year, month, workingDays: calendar.workingDays(start, end).length, rows };
  }

  async monthlyReportCsv(year: number, month: number, group?: ReportGroup) {
    const report = await this.monthlyReport(year, month, group);
    return toCsv(
      ['Code', 'Name', 'Department', 'Designation', 'Shift', 'Present', 'Late', 'Half days', 'On leave', 'WFH', 'Absent', 'Avg hours'],
      report.rows.map((r) => [r.code, r.name, r.department, r.designation, SHIFTS[r.shift].label, r.present, r.late, r.halfDays, r.onLeave, r.wfh, r.absent, formatMinutes(r.avgWorkMinutes)]),
    );
  }

  /** Every person (employees and management), every day of the month, with check-in and check-out. */
  async monthlyDetailCsv(year: number, month: number, group?: ReportGroup) {
    const report = await this.monthlyReport(year, month, group);
    const rows = report.rows.flatMap((r) =>
      r.days
        .filter((d) => d.status !== 'UPCOMING')
        .map((d) => [r.code, r.name, r.department, r.designation, SHIFTS[r.shift].label, d.date, d.status, d.checkIn ?? '', d.checkOut ?? '', formatMinutes(d.workMinutes)]),
    );
    return toCsv(['Code', 'Name', 'Department', 'Designation', 'Shift', 'Date', 'Status', 'Check-in', 'Check-out', 'Hours worked'], rows);
  }

  private groupFilter(group?: ReportGroup): Prisma.EmployeeWhereInput {
    const inManagement = { user: { role: { in: [...MANAGEMENT_ROLES] } } };
    switch (group) {
      case 'management':
        return inManagement;
      case 'employees':
        return { NOT: inManagement };
      default:
        return {};
    }
  }
}
