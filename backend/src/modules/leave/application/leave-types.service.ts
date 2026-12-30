import { BadRequestException, Injectable } from '@nestjs/common';
import type { LeaveType } from '../../../generated/prisma/client';
import { PrismaService, RequestContext, TtlCache, orNotFound } from '../../../shared';
import { AuditService } from '../../audit';
import { round1 } from '../domain/leave-policy';
import { LeaveBalanceService } from './leave-balance.service';

export interface LeaveTypeInput {
  code: string; name: string; annualQuota: number; isPaid?: boolean; unlimited?: boolean; carryForward?: boolean;
  maxCarryForward?: number; allowHalfDay?: boolean; minNoticeHours?: number; countsAsPresent?: boolean; isActive?: boolean;
}

const listKey = (companyId: string, includeInactive: boolean) => `${companyId}:${includeInactive ? 'all' : 'active'}`;

@Injectable()
export class LeaveTypesService {
  /** Leave types change a few times a year but are asked for by every leave screen. */
  private readonly lists = new TtlCache<LeaveType[]>(5 * 60_000);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContext,
    private readonly audit: AuditService,
    private readonly balances: LeaveBalanceService,
  ) {}

  list(includeInactive = false) {
    return this.lists.get(listKey(this.ctx.companyId, includeInactive), () =>
      this.prisma.db.leaveType.findMany({ where: includeInactive ? {} : { isActive: true }, orderBy: { code: 'asc' } }));
  }

  private forget(companyId: string) {
    this.lists.delete(listKey(companyId, true));
    this.lists.delete(listKey(companyId, false));
  }

  async create(input: LeaveTypeInput) {
    const t = await this.prisma.db.leaveType.create({ data: { ...input, companyId: this.ctx.companyId, code: input.code.toUpperCase() } });
    this.forget(t.companyId);
    await this.audit.record({ action: 'leave_type.created', entity: 'LeaveType', entityId: t.id, summary: `Leave type ${t.name} created` });
    return t;
  }

  /** Quota changes apply to balances of the current and future years that were allocated from the old quota. */
  async update(id: string, input: Partial<LeaveTypeInput>) {
    const before = orNotFound(await this.prisma.db.leaveType.findUnique({ where: { id } }), 'Leave type');
    if (input.code && input.code.toUpperCase() !== before.code) throw new BadRequestException('Leave type code cannot be changed');
    const { code: _c, ...data } = input;
    const updated = await this.prisma.db.leaveType.update({ where: { id }, data });
    this.forget(updated.companyId);
    await this.audit.record({ action: 'leave_type.updated', entity: 'LeaveType', entityId: id, summary: `Leave type ${updated.name} updated`, before, after: data });
    return updated;
  }

  /** HR adjustment (comp-off credit, correction, encashment) — positive adds days, negative removes. */
  async adjust(input: { employeeId: string; leaveTypeId: string; period: number; days: number; reason: string }) {
    if (input.days === 0) throw new BadRequestException('Adjustment cannot be zero');
    const companyId = this.ctx.companyId;
    const type = orNotFound(await this.prisma.db.leaveType.findUnique({ where: { id: input.leaveTypeId } }), 'Leave type');
    if (type.unlimited) throw new BadRequestException(`${type.name} has no balance to adjust`);
    const employee = orNotFound(await this.prisma.db.employee.findUnique({ where: { id: input.employeeId }, select: { code: true } }), 'Employee');
    await this.prisma.db.$transaction(async (tx) => {
      const row = await this.balances.lockRow(tx, companyId, input.employeeId, input.leaveTypeId, input.period);
      const after = row.allocated + row.carriedForward + row.adjusted + input.days - row.used - row.pending;
      if (after < 0) throw new BadRequestException('Adjustment would make the balance negative');
      await this.balances.move(tx, { employeeId: input.employeeId, leaveTypeId: input.leaveTypeId, period: input.period }, { adjusted: round1(input.days) });
    });
    await this.audit.record({
      action: 'leave.balance_adjusted', entity: 'LeaveBalance', entityId: input.employeeId,
      summary: `${employee.code}: ${input.days > 0 ? '+' : ''}${input.days} ${type.name} (period ${input.period}) — ${input.reason}`,
    });
    return this.balances.summary(companyId, input.employeeId, input.period);
  }
}
