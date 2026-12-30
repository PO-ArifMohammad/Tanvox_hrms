import { BadRequestException, ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { ApprovalStatus, LeaveRequest, LeaveType, Prisma } from '../../../generated/prisma/client';
import {
  addDays, dateOnly, matchAllWords, P, PageQuery, paged, PrismaService, readableDate, RequestContext, SequenceService, skipTake, todayIn, type Tx, zonedTime, fullName, orNotFound,
} from '../../../shared';
import { AuditService } from '../../audit';
import { EmployeesFacade } from '../../employees';
import { OrganizationFacade } from '../../organization';
import { available, leaveDays } from '../domain/leave-policy';
import { LeaveEvents, type LeaveEvent } from '../events';
import { LeaveBalanceService } from './leave-balance.service';

/** How far back an employee may file leave (e.g. sick leave reported after the fact). */
const MAX_BACKDATE_DAYS = 30;
const ALREADY_HANDLED = 'Someone has just acted on this request. Refresh to see its latest status.';

export interface ApplyLeaveInput {
  leaveTypeId: string;
  fromDate: string;
  toDate: string;
  halfDay?: boolean;
  reason: string;
}

export interface LeaveListQuery extends PageQuery {
  status?: ApprovalStatus;
  employeeId?: string;
  year?: number;
}

const REQUEST_INCLUDE = {
  leaveType: { select: { id: true, code: true, name: true, countsAsPresent: true } },
  employee: { select: { id: true, code: true, firstName: true, lastName: true, department: { select: { name: true } } } },
  manager: { select: { id: true, firstName: true, lastName: true } },
} satisfies Prisma.LeaveRequestInclude;

type RequestWithRelations = LeaveRequest & {
  leaveType: { id: string; code: string; name: string; countsAsPresent: boolean };
  employee: { id: string; code: string; firstName: string; lastName: string };
};

@Injectable()
export class LeaveService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContext,
    private readonly balances: LeaveBalanceService,
    private readonly sequences: SequenceService,
    private readonly employees: EmployeesFacade,
    private readonly org: OrganizationFacade,
    private readonly audit: AuditService,
    private readonly events: EventEmitter2,
  ) {}

  // ── Employee self-service ─────────────────────────────────

  async apply(input: ApplyLeaveInput) {
    const companyId = this.ctx.companyId;
    const employeeId = this.ctx.employeeId;
    const from = dateOnly(input.fromDate);
    const to = dateOnly(input.toDate);
    const halfDay = !!input.halfDay;

    const type = await this.prisma.db.leaveType.findUnique({ where: { id: input.leaveTypeId } });
    if (!type || !type.isActive) throw new BadRequestException('Leave type is not available');
    if (halfDay && !type.allowHalfDay) throw new BadRequestException(`${type.name} leave cannot be taken as a half day`);
    const period = await this.balances.periodAt(companyId, from);
    if (to > period.end) {
      throw new BadRequestException(`A request cannot span two leave periods — the current one ends on ${readableDate(period.end)}; submit one request per period`);
    }

    const policy = await this.org.policy(companyId);
    const today = todayIn(policy.timezone);
    if (from < addDays(today, -MAX_BACKDATE_DAYS)) throw new BadRequestException(`Leave can be back-dated by at most ${MAX_BACKDATE_DAYS} days`);
    if (type.minNoticeHours > 0) {
      const startsAt = zonedTime(from, policy.workStart, policy.timezone);
      if (startsAt.getTime() - Date.now() < type.minNoticeHours * 3_600_000) {
        throw new BadRequestException(`${type.name} requests need at least ${type.minNoticeHours} hours' notice`);
      }
    }

    const employee = await this.employees.get(companyId, employeeId);
    if (from < employee.joinedOn) throw new BadRequestException('Leave cannot start before your joining date');
    if (employee.exitedOn && to > employee.exitedOn) throw new BadRequestException(`Leave cannot go past your last working day, ${readableDate(employee.exitedOn)}`);

    const calendar = await this.org.calendar(companyId, from, to);
    const days = leaveDays(calendar, from, to, halfDay);

    const year = from.getUTCFullYear();
    const managerId = employee.managerId;
    const request = await this.prisma.db.$transaction(async (tx) => {
      // One application at a time per person, so two clicks cannot both pass the overlap check.
      await this.balances.lockEmployee(tx, employeeId);
      const overlap = await tx.leaveRequest.findFirst({
        where: { employeeId, status: { in: ['PENDING', 'APPROVED'] }, fromDate: { lte: to }, toDate: { gte: from } },
        select: { code: true },
      });
      if (overlap) throw new BadRequestException(`These dates overlap with your request ${overlap.code}`);
      const balance = await this.balances.lockRow(tx, companyId, employeeId, type.id, period.key);
      if (!type.unlimited && available(balance) < days) {
        throw new BadRequestException(`Insufficient ${type.name} balance: ${available(balance)} day(s) available, ${days} requested`);
      }
      const code = await this.sequences.code(companyId, 'LV', 4, year, tx);
      const created = await tx.leaveRequest.create({
        data: {
          companyId, code, employeeId, leaveTypeId: type.id, fromDate: from, toDate: to, halfDay, days,
          reason: input.reason.trim(), managerId, stage: managerId ? 'MANAGER_REVIEW' : 'HR_REVIEW',
        },
        include: REQUEST_INCLUDE,
      });
      await this.balances.move(tx, { employeeId, leaveTypeId: type.id, period: period.key }, { pending: days });
      return created;
    });

    await this.emit(LeaveEvents.Requested, request);
    return request;
  }

  async cancel(id: string) {
    const request = await this.find(id);
    if (request.employeeId !== this.ctx.actor.employeeId) throw new ForbiddenException('You can only cancel your own requests');
    if (request.status === 'APPROVED') {
      const policy = await this.org.policy(this.ctx.companyId);
      if (request.fromDate <= todayIn(policy.timezone)) throw new BadRequestException('Approved leave that has already started cannot be cancelled — ask HR');
    } else if (request.status !== 'PENDING') {
      throw new BadRequestException(`A ${request.status.toLowerCase()} request cannot be cancelled`);
    }
    const wasApproved = request.status === 'APPROVED';
    const key = await this.key(request);
    const updated = await this.prisma.db.$transaction(async (tx) => {
      await this.lockUnchanged(tx, request, key.period);
      await this.balances.move(tx, key, wasApproved ? { used: -request.days } : { pending: -request.days });
      return tx.leaveRequest.update({ where: { id }, data: { status: 'CANCELLED', stage: 'CLOSED' }, include: REQUEST_INCLUDE });
    });
    await this.emit(LeaveEvents.Cancelled, updated, { wasApproved });
    return updated;
  }

  // ── Approvals ─────────────────────────────────────────────

  /** Requests the caller can act on right now. */
  async approvalQueue() {
    const actor = this.ctx.actor;
    const canHr = this.ctx.can(P.LeaveApproveHr);
    const or: Prisma.LeaveRequestWhereInput[] = [];
    if (actor.employeeId && this.ctx.can(P.LeaveApproveTeam)) or.push({ stage: 'MANAGER_REVIEW', managerId: actor.employeeId });
    if (canHr) or.push({ stage: { in: ['HR_REVIEW', 'MANAGER_REVIEW'] } });
    if (!or.length) return [];
    return this.prisma.db.leaveRequest.findMany({
      where: { status: 'PENDING', OR: or, ...(actor.employeeId ? { employeeId: { not: actor.employeeId } } : {}) },
      include: REQUEST_INCLUDE,
      orderBy: { fromDate: 'asc' },
    });
  }

  async approve(id: string, note?: string) {
    const request = await this.find(id);
    const action = this.assertCanAct(request);

    if (action === 'manager') {
      const { count } = await this.prisma.db.leaveRequest.updateMany({
        where: { id, status: 'PENDING', stage: 'MANAGER_REVIEW' },
        data: { stage: 'HR_REVIEW', managerActedAt: new Date(), managerNote: note },
      });
      if (!count) throw new ConflictException(ALREADY_HANDLED);
      const updated = await this.find(id);
      await this.audit.record({ action: 'leave.manager_approved', entity: 'LeaveRequest', entityId: id, summary: `${request.code} approved by manager, sent to HR` });
      await this.emit(LeaveEvents.ManagerApproved, updated);
      return updated;
    }

    // Final (HR) approval — consumes the balance.
    const key = await this.key(request);
    const updated = await this.prisma.db.$transaction(async (tx) => {
      await this.lockUnchanged(tx, request, key.period);
      await this.balances.move(tx, key, { pending: -request.days, used: request.days });
      return tx.leaveRequest.update({
        where: { id },
        data: {
          status: 'APPROVED', stage: 'CLOSED', hrActorUserId: this.ctx.actor.userId, hrActedAt: new Date(), hrNote: note,
          ...(request.stage === 'MANAGER_REVIEW' ? { managerActedAt: new Date(), managerNote: 'Approved directly by HR' } : {}),
        },
        include: REQUEST_INCLUDE,
      });
    });
    await this.audit.record({ action: 'leave.approved', entity: 'LeaveRequest', entityId: id, summary: `${request.code} approved (${request.days} day(s) of ${request.leaveType.name})` });
    await this.emit(LeaveEvents.Approved, updated);
    return updated;
  }

  async reject(id: string, note: string) {
    const request = await this.find(id);
    const action = this.assertCanAct(request);
    const key = await this.key(request);
    const updated = await this.prisma.db.$transaction(async (tx) => {
      await this.lockUnchanged(tx, request, key.period);
      // Release the held days.
      await this.balances.move(tx, key, { pending: -request.days });
      return tx.leaveRequest.update({
        where: { id },
        data: action === 'manager'
          ? { status: 'REJECTED', stage: 'CLOSED', managerActedAt: new Date(), managerNote: note }
          : { status: 'REJECTED', stage: 'CLOSED', hrActorUserId: this.ctx.actor.userId, hrActedAt: new Date(), hrNote: note },
        include: REQUEST_INCLUDE,
      });
    });
    await this.audit.record({ action: 'leave.rejected', entity: 'LeaveRequest', entityId: id, summary: `${request.code} rejected: ${note}` });
    await this.emit(LeaveEvents.Rejected, updated, { note });
    return updated;
  }

  // ── Queries ───────────────────────────────────────────────

  myRequests(year?: number) {
    return this.prisma.db.leaveRequest.findMany({
      where: { employeeId: this.ctx.employeeId, ...(year ? { fromDate: { gte: dateOnly(`${year}-01-01`), lte: dateOnly(`${year}-12-31`) } } : {}) },
      include: REQUEST_INCLUDE,
      orderBy: { fromDate: 'desc' },
    });
  }

  async list(q: LeaveListQuery) {
    const scope = await this.visibleEmployeeFilter();
    const where: Prisma.LeaveRequestWhereInput = {
      ...scope,
      ...(q.status ? { status: q.status } : {}),
      ...(q.employeeId ? { employeeId: q.employeeId } : {}),
      ...(q.year ? { fromDate: { gte: dateOnly(`${q.year}-01-01`), lte: dateOnly(`${q.year}-12-31`) } } : {}),
      AND: matchAllWords<Prisma.LeaveRequestWhereInput>(q.search, (c) => [{ code: c }, { employee: { firstName: c } }, { employee: { lastName: c } }]),
    };
    const [items, total] = await Promise.all([
      this.prisma.db.leaveRequest.findMany({ where, include: REQUEST_INCLUDE, orderBy: { createdAt: 'desc' }, ...skipTake(q) }),
      this.prisma.db.leaveRequest.count({ where }),
    ]);
    return paged(items, total, q);
  }

  async get(id: string) {
    const request = await this.find(id);
    const actor = this.ctx.actor;
    const allowed = request.employeeId === actor.employeeId || request.managerId === actor.employeeId || this.ctx.can(P.LeaveViewAll);
    if (!allowed) throw new ForbiddenException();
    return request;
  }

  /** Employees on approved (non-WFH) leave on a date — for dashboards and team views. */
  async onLeave(dateIso?: string) {
    const policy = await this.org.policy(this.ctx.companyId);
    const day = dateIso ? dateOnly(dateIso) : todayIn(policy.timezone);
    const scope = await this.visibleEmployeeFilter(true);
    return this.prisma.db.leaveRequest.findMany({
      where: { ...scope, status: 'APPROVED', fromDate: { lte: day }, toDate: { gte: day }, leaveType: { countsAsPresent: false } },
      include: REQUEST_INCLUDE,
    });
  }

  // ── Helpers ───────────────────────────────────────────────

  private async find(id: string): Promise<RequestWithRelations> {
    const r = orNotFound(await this.prisma.db.leaveRequest.findUnique({ where: { id }, include: REQUEST_INCLUDE }), 'Leave request');
    return r;
  }

  /** Locks the balance, then makes sure nobody acted on the request while we waited (double click, two approvers). */
  private async lockUnchanged(tx: Tx, request: LeaveRequest, period: number) {
    await this.balances.lockRow(tx, request.companyId, request.employeeId, request.leaveTypeId, period);
    const { count } = await (tx as unknown as PrismaService['unscoped']).leaveRequest.updateMany({
      where: { id: request.id, status: request.status, stage: request.stage }, data: { updatedAt: new Date() },
    });
    if (!count) throw new ConflictException(ALREADY_HANDLED);
  }

  private assertCanAct(request: LeaveRequest): 'manager' | 'hr' {
    const actor = this.ctx.actor;
    if (request.status !== 'PENDING') throw new BadRequestException(`This request is already ${request.status.toLowerCase()}`);
    if (request.employeeId === actor.employeeId) throw new ForbiddenException('You cannot act on your own leave request');
    if (this.ctx.can(P.LeaveApproveHr)) return 'hr';
    if (request.stage === 'MANAGER_REVIEW' && request.managerId === actor.employeeId && this.ctx.can(P.LeaveApproveTeam)) return 'manager';
    throw new ForbiddenException(request.stage === 'HR_REVIEW' ? 'This request is awaiting HR approval' : 'Only the reporting manager can review this request');
  }

  /** HR/CEO see everyone; managers see their reporting line; others only themselves. */
  private async visibleEmployeeFilter(includeTeam = true): Promise<Prisma.LeaveRequestWhereInput> {
    if (this.ctx.can(P.LeaveViewAll)) return {};
    const me = this.ctx.employeeId;
    if (includeTeam && this.ctx.can(P.LeaveApproveTeam)) {
      const ids = await this.employees.reportIds(this.ctx.companyId, me);
      return { employeeId: { in: [me, ...ids] } };
    }
    return { employeeId: me };
  }

  private async key(r: LeaveRequest) {
    const period = await this.balances.periodAt(r.companyId, r.fromDate);
    return { employeeId: r.employeeId, leaveTypeId: r.leaveTypeId, period: period.key };
  }

  private async emit(name: string, r: RequestWithRelations & { leaveType: Pick<LeaveType, 'name' | 'countsAsPresent'> }, extra: Partial<LeaveEvent> = {}) {
    const event: LeaveEvent = {
      companyId: r.companyId, requestId: r.id, code: r.code, employeeId: r.employeeId,
      employeeName: fullName(r.employee), leaveType: r.leaveType.name,
      fromDate: r.fromDate, toDate: r.toDate, days: r.days, halfDay: r.halfDay,
      countsAsPresent: r.leaveType.countsAsPresent, managerId: r.managerId, ...extra,
    };
    await this.events.emitAsync(name, event);
  }
}
