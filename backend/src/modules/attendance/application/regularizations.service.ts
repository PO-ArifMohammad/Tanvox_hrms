import { BadRequestException, ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Prisma } from '../../../generated/prisma/client';
import { addDays, dateOnly, fullName, isoDate, localHHmm, orNotFound, P, PrismaService, RequestContext, SHIFTS, todayIn, zonedTime } from '../../../shared';
import { AuditService } from '../../audit';
import { EmployeesFacade } from '../../employees';
import { OrganizationFacade } from '../../organization';
import { classify } from '../domain/attendance-rules';
import { AttendanceEvents, type RegularizationEvent } from '../events';
import { AttendancePolicyService } from './attendance-policy.service';

const MAX_REGULARIZE_DAYS = 30;

/** Corrections for missed or wrong punches: an employee asks, their manager or HR reviews. */
@Injectable()
export class RegularizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContext,
    private readonly org: OrganizationFacade,
    private readonly employees: EmployeesFacade,
    private readonly audit: AuditService,
    private readonly events: EventEmitter2,
    private readonly policies: AttendancePolicyService,
  ) {}

  async request(input: { date: string; checkIn: string; checkOut: string; reason: string }) {
    const companyId = this.ctx.companyId;
    const employeeId = this.ctx.employeeId;
    const { policy, shift } = await this.policies.shiftPolicy(employeeId);
    const day = dateOnly(input.date);
    const today = todayIn(policy.timezone);
    if (day >= today) throw new BadRequestException('Only past days can be regularized');
    if (day < addDays(today, -MAX_REGULARIZE_DAYS)) throw new BadRequestException(`Requests must be within ${MAX_REGULARIZE_DAYS} days`);
    // Night shift: a check-out earlier than check-in is the next morning.
    const overnight = SHIFTS[shift].overnight && input.checkOut <= input.checkIn;
    if (input.checkIn >= input.checkOut && !overnight) throw new BadRequestException('Check-out must be after check-in');
    const existing = await this.prisma.db.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId, date: day } } });
    if (existing?.status === 'ON_LEAVE' && !(await this.policies.onHalfDayLeave(employeeId, day))) throw new BadRequestException('You were on approved leave that day');
    const dup = await this.prisma.db.regularizationRequest.findFirst({ where: { employeeId, date: day, status: 'PENDING' } });
    if (dup) throw new ConflictException('A request for this day is already pending');

    const employee = await this.employees.get(companyId, employeeId);
    if (day < employee.joinedOn) throw new BadRequestException('That day is before your joining date');
    const req = await this.prisma.db.regularizationRequest.create({
      data: {
        companyId, employeeId, date: day, reason: input.reason.trim(),
        checkIn: zonedTime(day, input.checkIn, policy.timezone), checkOut: zonedTime(overnight ? addDays(day, 1) : day, input.checkOut, policy.timezone),
      },
    });
    await this.events.emitAsync(AttendanceEvents.RegularizationRequested, {
      companyId, requestId: req.id, employeeId, employeeName: fullName(employee), managerId: employee.managerId, date: day, status: 'PENDING',
    } satisfies RegularizationEvent);
    return req;
  }

  mine() {
    return this.prisma.db.regularizationRequest.findMany({ where: { employeeId: this.ctx.employeeId }, orderBy: { date: 'desc' }, take: 50 });
  }

  async queue() {
    const where: Prisma.RegularizationRequestWhereInput = { status: 'PENDING', employeeId: { not: this.ctx.actor.employeeId ?? undefined } };
    if (!this.ctx.can(P.AttendanceManage)) {
      const ids = await this.employees.reportIds(this.ctx.companyId, this.ctx.employeeId);
      where.employeeId = { in: ids };
    }
    const policy = await this.org.policy(this.ctx.companyId);
    const rows = await this.prisma.db.regularizationRequest.findMany({
      where,
      include: { employee: { select: { code: true, firstName: true, lastName: true } } },
      orderBy: { date: 'asc' },
    });
    return rows.map((r) => ({ ...r, checkInLocal: localHHmm(r.checkIn, policy.timezone), checkOutLocal: localHHmm(r.checkOut, policy.timezone) }));
  }

  async review(id: string, approve: boolean, note?: string) {
    const companyId = this.ctx.companyId;
    const req = orNotFound(
      await this.prisma.db.regularizationRequest.findUnique({ where: { id }, include: { employee: { select: { firstName: true, lastName: true, managerId: true } } } }),
      'Request',
    );
    if (req.status !== 'PENDING') throw new BadRequestException('This request has already been reviewed');
    if (req.employeeId === this.ctx.actor.employeeId) throw new ForbiddenException('You cannot review your own request');
    if (!this.ctx.can(P.AttendanceManage)) {
      const ids = await this.employees.reportIds(companyId, this.ctx.employeeId);
      if (!ids.includes(req.employeeId)) throw new ForbiddenException('Only the reporting manager or HR can review this');
    }
    const { policy } = await this.policies.shiftPolicy(req.employeeId);
    const halfDayLeave = await this.policies.onHalfDayLeave(req.employeeId, req.date);
    await this.prisma.db.$transaction(async (tx) => {
      await tx.regularizationRequest.update({
        where: { id },
        data: { status: approve ? 'APPROVED' : 'REJECTED', reviewerId: this.ctx.actor.userId, reviewedAt: new Date(), reviewNote: note },
      });
      if (approve) {
        // Breaks already logged that day still count against worked time; an open break is dropped.
        const existing = await tx.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: req.employeeId, date: req.date } }, select: { breakSeconds: true } });
        const { status: worked, workMinutes } = classify(req.date, req.checkIn, req.checkOut, policy, existing?.breakSeconds ?? 0);
        const status = halfDayLeave ? 'HALF_DAY' : worked;
        await tx.attendanceRecord.upsert({
          where: { employeeId_date: { employeeId: req.employeeId, date: req.date } },
          create: { companyId, employeeId: req.employeeId, date: req.date, checkIn: req.checkIn, checkOut: req.checkOut, workMinutes, status, source: 'REGULARIZED', note: req.reason },
          update: { checkIn: req.checkIn, checkOut: req.checkOut, workMinutes, breakStartedAt: null, status, source: 'REGULARIZED', note: req.reason },
        });
      }
    });
    await this.audit.record({ action: `attendance.regularization_${approve ? 'approved' : 'rejected'}`, entity: 'AttendanceRecord', entityId: req.employeeId, summary: `${isoDate(req.date)} ${approve ? 'approved' : 'rejected'}${note ? `: ${note}` : ''}` });
    await this.events.emitAsync(AttendanceEvents.RegularizationReviewed, {
      companyId, requestId: id, employeeId: req.employeeId, employeeName: fullName(req.employee),
      managerId: req.employee.managerId, date: req.date, status: approve ? 'APPROVED' : 'REJECTED', note,
    } satisfies RegularizationEvent);
  }
}
