import { ForbiddenException, Injectable } from '@nestjs/common';
import { P, PrismaService, RequestContext, shiftDay, SHIFTS } from '../../../shared';
import { EmployeesFacade } from '../../employees';
import { LeaveFacade } from '../../leave';
import { OrganizationFacade } from '../../organization';

/** Which rules apply to a person, and whose attendance the caller may see. Shared by the attendance services. */
@Injectable()
export class AttendancePolicyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContext,
    private readonly org: OrganizationFacade,
    private readonly employees: EmployeesFacade,
    private readonly leave: LeaveFacade,
  ) {}

  /** Approved leave for half of the day (work-from-home does not count: that is a full working day). */
  onHalfDayLeave(employeeId: string, day: Date) {
    return this.leave.hasHalfDayLeave(this.ctx.companyId, employeeId, day);
  }

  /**
   * The employee's working policy: company rules with their shift's start/end (General Shift
   * follows the company's working hours from Settings), and the
   * attendance day a punch made now belongs to (a night shift's morning check-out closes the
   * previous day's record).
   */
  async shiftPolicy(employeeId: string, now = new Date()) {
    const [policy, employee] = await Promise.all([
      this.org.policy(this.ctx.companyId),
      this.prisma.db.employee.findUnique({ where: { id: employeeId }, select: { shift: true } }),
    ]);
    const shift = employee?.shift ?? 'GENERAL';
    return {
      policy: shift === 'GENERAL' ? policy : { ...policy, workStart: SHIFTS[shift].start, workEnd: SHIFTS[shift].end },
      day: shiftDay(shift, policy.timezone, now),
      shift,
    };
  }

  /** null = everyone in the company; otherwise the caller's reporting line (plus themselves). */
  async visibleEmployees(): Promise<string[] | null> {
    if (this.ctx.can(P.AttendanceAll)) return null;
    if (this.ctx.can(P.AttendanceTeam)) {
      const me = this.ctx.employeeId;
      return [me, ...(await this.employees.reportIds(this.ctx.companyId, me))];
    }
    return [this.ctx.employeeId];
  }

  async assertCanView(employeeId: string) {
    const scope = await this.visibleEmployees();
    if (scope && !scope.includes(employeeId)) throw new ForbiddenException('You cannot view this employee’s attendance');
  }
}
