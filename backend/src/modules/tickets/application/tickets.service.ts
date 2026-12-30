import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Priority, Prisma, Ticket, TicketStatus } from '../../../generated/prisma/client';
import { P, PageQuery, paged, PrismaService, RequestContext, SequenceService, skipTake, fullName, orNotFound } from '../../../shared';
import { EmployeesFacade } from '../../employees';
import { canMoveStatus, isFinished, isOverdue, STATUS_LABEL } from '../domain/ticket-rules';
import { SLA_HOURS, TICKET_CATEGORIES, TicketEvents, type TicketEvent } from '../events';

export interface TicketQuery extends PageQuery {
  status?: TicketStatus;
  priority?: Priority;
  category?: string;
  scope?: 'mine' | 'assigned' | 'testing' | 'all';
}

const PERSON = { select: { id: true, code: true, firstName: true, lastName: true } } as const;
const INCLUDE = { raisedBy: PERSON, assignee: PERSON, tester: PERSON, _count: { select: { activity: true } } } satisfies Prisma.TicketInclude;

/** Which tickets a list shows. Only support managers can see all of them. */
function visibilityFilter(scope: TicketQuery['scope'], me: string, canManage: boolean): Prisma.TicketWhereInput {
  const involved: Prisma.TicketWhereInput = { OR: [{ raisedById: me }, { assigneeId: me }, { testerId: me }] };
  switch (scope) {
    case 'assigned':
      return { assigneeId: me };
    case 'testing':
      return { testerId: me };
    case 'all':
      return canManage ? {} : involved;
    default:
      return involved;
  }
}

@Injectable()
export class TicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContext,
    private readonly sequences: SequenceService,
    private readonly employees: EmployeesFacade,
    private readonly events: EventEmitter2,
  ) {}

  async list(q: TicketQuery) {
    const canManage = this.ctx.can(P.TicketsManage);
    const me = this.ctx.employeeId;
    const visibility = visibilityFilter(q.scope ?? (canManage ? 'all' : 'mine'), me, canManage);
    const where: Prisma.TicketWhereInput = {
      ...visibility,
      ...(q.status ? { status: q.status } : {}),
      ...(q.priority ? { priority: q.priority } : {}),
      ...(q.category ? { category: q.category } : {}),
      ...(q.search ? { AND: [{ OR: [{ title: { contains: q.search, mode: 'insensitive' } }, { code: { contains: q.search, mode: 'insensitive' } }] }] } : {}),
    };
    const [items, total, counts] = await Promise.all([
      this.prisma.db.ticket.findMany({ where, include: INCLUDE, orderBy: [{ createdAt: 'desc' }], ...skipTake(q) }),
      this.prisma.db.ticket.count({ where }),
      this.prisma.db.ticket.groupBy({ by: ['status'], where: visibility, _count: true }),
    ]);
    const now = new Date();
    return {
      ...paged(items.map((t) => ({ ...t, overdue: isOverdue(t, now) })), total, q),
      statusCounts: Object.fromEntries(counts.map((c) => [c.status, c._count])),
    };
  }

  async get(id: string) {
    const t = orNotFound(await this.prisma.db.ticket.findUnique({ where: { id }, include: { ...INCLUDE, activity: { orderBy: { createdAt: 'asc' } } } }), 'Ticket');
    this.assertVisible(t);
    return t;
  }

  async create(input: { title: string; description?: string; category: string; priority: Priority; assigneeId?: string; testerId?: string }) {
    if (!TICKET_CATEGORIES.includes(input.category)) throw new BadRequestException('Unknown category');
    const companyId = this.ctx.companyId;
    if (input.assigneeId) {
      if (!this.ctx.can(P.TicketsManage)) throw new ForbiddenException('Only support managers can assign tickets');
      await this.employees.assertActive(companyId, [input.assigneeId]);
    }
    if (input.testerId) {
      if (!this.ctx.can(P.TicketsManage)) throw new ForbiddenException('Only support managers can pick the tester when raising a ticket');
      await this.employees.assertActive(companyId, [input.testerId]);
    }
    const code = await this.sequences.code(companyId, 'TKT', 4);
    const ticket = await this.prisma.db.ticket.create({
      data: {
        companyId, code, title: input.title.trim(), description: input.description, category: input.category, priority: input.priority,
        raisedById: this.ctx.employeeId, assigneeId: input.assigneeId ?? null, testerId: input.testerId ?? null,
        dueAt: new Date(Date.now() + SLA_HOURS[input.priority] * 3_600_000),
      },
      include: INCLUDE,
    });
    await this.log(ticket.id, 'STATUS', 'Ticket opened');
    await this.emit(TicketEvents.Created, ticket);
    if (ticket.assigneeId) await this.emit(TicketEvents.Assigned, ticket);
    if (ticket.testerId) await this.emit(TicketEvents.TesterAssigned, ticket);
    return ticket;
  }

  /**
   * - Managers: change anything.
   * - Assignee: move status (except closing someone else's ticket is allowed once resolved).
   * - Raiser: close a resolved ticket, or reopen it.
   * - Tester: close a resolved ticket, or send it back to be worked on.
   */
  async update(id: string, input: { status?: TicketStatus; assigneeId?: string | null; testerId?: string | null; priority?: Priority }) {
    const t = orNotFound(await this.prisma.db.ticket.findUnique({ where: { id } }), 'Ticket');
    this.assertVisible(t);
    const me = this.ctx.actor.employeeId;
    const isManager = this.ctx.can(P.TicketsManage);
    const isAssignee = !!me && t.assigneeId === me;
    const isTester = !!me && t.testerId === me;
    const party = { isManager, isAssignee, isTester, isRaiser: t.raisedById === me };

    if ((input.assigneeId !== undefined || input.priority) && !isManager) throw new ForbiddenException('Only support managers can reassign or re-prioritise');
    if (input.status && !canMoveStatus(party, t.status, input.status)) {
      throw new ForbiddenException(isTester ? 'You can close a ticket or send it back once it is resolved' : 'You can close or reopen your ticket once it is resolved');
    }
    if (input.assigneeId) await this.employees.assertActive(this.ctx.companyId, [input.assigneeId]);
    // The tester is chosen by support managers or by whoever is working the ticket.
    if (input.testerId !== undefined && !isManager && !isAssignee) throw new ForbiddenException('Only support managers or the assignee can choose the tester');
    if (input.testerId) await this.employees.assertActive(this.ctx.companyId, [input.testerId]);

    const data: Prisma.TicketUpdateInput = {};
    if (input.status && input.status !== t.status) {
      data.status = input.status;
      data.resolvedAt = isFinished(input.status) ? (t.resolvedAt ?? new Date()) : null;
    }
    if (input.priority && input.priority !== t.priority) {
      data.priority = input.priority;
      data.dueAt = new Date(t.createdAt.getTime() + SLA_HOURS[input.priority] * 3_600_000);
    }
    if (input.assigneeId !== undefined && input.assigneeId !== t.assigneeId) {
      data.assignee = input.assigneeId ? { connect: { id: input.assigneeId } } : { disconnect: true };
      if (input.assigneeId && t.status === 'OPEN' && !input.status) data.status = 'IN_PROGRESS';
    }
    if (input.testerId !== undefined && input.testerId !== t.testerId) {
      data.tester = input.testerId ? { connect: { id: input.testerId } } : { disconnect: true };
    }
    const updated = await this.prisma.db.ticket.update({ where: { id }, data, include: INCLUDE });
    if (data.tester) await this.log(id, 'ASSIGNMENT', updated.tester ? `Tester: ${fullName(updated.tester)}` : 'Tester removed');
    if (data.tester && updated.testerId) await this.emit(TicketEvents.TesterAssigned, updated);

    if (data.status) await this.log(id, 'STATUS', `Status changed from ${STATUS_LABEL[t.status]} to ${STATUS_LABEL[updated.status]}`);
    if (data.priority) await this.log(id, 'PRIORITY', `Priority changed from ${t.priority} to ${updated.priority}`);
    if (data.assignee) {
      await this.log(id, 'ASSIGNMENT', updated.assignee ? `Assigned to ${fullName(updated.assignee)}` : 'Unassigned');
      if (updated.assigneeId) await this.emit(TicketEvents.Assigned, updated);
    }
    if (data.status) await this.emit(TicketEvents.StatusChanged, updated);
    return updated;
  }

  async comment(id: string, body: string) {
    const t = orNotFound(await this.prisma.db.ticket.findUnique({ where: { id } }), 'Ticket');
    this.assertVisible(t);
    const entry = await this.log(id, 'COMMENT', body.trim());
    await this.emit(TicketEvents.Commented, t);
    return entry;
  }

  private log(ticketId: string, kind: string, body: string) {
    const actor = this.ctx.actor;
    return this.prisma.db.ticketActivity.create({ data: { companyId: this.ctx.companyId, ticketId, kind, body, authorUserId: actor.userId, authorName: actor.name } });
  }

  private assertVisible(t: Ticket) {
    if (this.ctx.can(P.TicketsManage)) return;
    const me = this.ctx.actor.employeeId;
    if (t.raisedById === me || t.assigneeId === me || t.testerId === me) return;
    throw new ForbiddenException('You cannot view this ticket');
  }

  private async emit(name: string, t: Ticket) {
    await this.events.emitAsync(name, {
      companyId: t.companyId, ticketId: t.id, code: t.code, title: t.title, status: t.status, raisedById: t.raisedById,
      assigneeId: t.assigneeId, testerId: t.testerId, actorUserId: this.ctx.actor.userId, actorName: this.ctx.actor.name,
    } satisfies TicketEvent);
  }
}
