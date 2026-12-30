import { Injectable } from '@nestjs/common';
import type { LeaveBalance, LeaveType } from '../../../generated/prisma/client';
import { fullName, groupBy, indexBy, periodFromKey, periodOf, previousPeriod, PrismaService, sumBy, unique, type LeavePeriod, type Tx } from '../../../shared';
import { OrganizationFacade } from '../../organization';
import { available, defaultPeriodDays, proratedForPeriod, round1 } from '../domain/leave-policy';

const balanceKey = (b: { employeeId: string; leaveTypeId: string }) => `${b.employeeId}:${b.leaveTypeId}`;

/** One leave type of one person in the leave report. */
function reportCell(type: Pick<LeaveType, 'id' | 'code' | 'unlimited'>, balance?: LeaveBalance) {
  const left = balance ? available(balance) : 0;
  return {
    leaveTypeId: type.id, code: type.code,
    total: balance ? round1(balance.allocated + balance.carriedForward + balance.adjusted) : 0,
    used: balance?.used ?? 0, pending: balance?.pending ?? 0,
    available: type.unlimited ? null : left,
  };
}

/**
 * Owns LeaveBalance rows. Leave is allocated per half of the financial year ("period", keyed
 * YYYYMM of its first month). HR sets the days each leave type gives in a period; until they do,
 * a period gives half the type's annual quota. Rows are created lazily, which also carries
 * unused days forward from the previous period for carry-forward types (up to the cap).
 */
@Injectable()
export class LeaveBalanceService {
  constructor(private readonly prisma: PrismaService, private readonly org: OrganizationFacade) {}

  /** The period containing a date (today when omitted), following the company's financial year. */
  async periodAt(companyId: string, date?: Date): Promise<LeavePeriod> {
    const policy = await this.org.policy(companyId);
    return periodOf(date ?? new Date(), policy.fyStartMonth);
  }

  async ensure(companyId: string, employeeId: string, period: number, tx?: Tx) {
    return (await this.ensureMany(companyId, [employeeId], period, tx)).get(employeeId) ?? [];
  }

  /** Balances of several people for a period, creating the missing ones. Same number of queries for one person or a thousand. */
  async ensureMany(companyId: string, employeeIds: string[], period: number, tx?: Tx) {
    const client = (tx ?? this.prisma.unscoped) as PrismaService['unscoped'];
    const loadTypes = () => client.leaveType.findMany({ where: { companyId, isActive: true }, orderBy: { code: 'asc' } });
    const loadBalances = () => client.leaveBalance.findMany({ where: { companyId, employeeId: { in: employeeIds }, period } });
    // A transaction has a single connection, so its queries take turns.
    const [types, existing] = tx ? [await loadTypes(), await loadBalances()] : await Promise.all([loadTypes(), loadBalances()]);
    const have = new Set(existing.map(balanceKey));
    const missing = employeeIds.flatMap((employeeId) => types.filter((type) => !have.has(balanceKey({ employeeId, leaveTypeId: type.id }))).map((type) => ({ employeeId, type })));
    if (missing.length) await this.createMissing(client, companyId, period, missing);
    const balances = indexBy(missing.length ? await loadBalances() : existing, balanceKey);
    return new Map(employeeIds.map((employeeId) => [
      employeeId,
      types.flatMap((leaveType) => {
        const balance = balances.get(balanceKey({ employeeId, leaveTypeId: leaveType.id }));
        return balance ? [{ ...balance, leaveType }] : [];
      }),
    ]));
  }

  private async createMissing(client: PrismaService['unscoped'], companyId: string, period: number, missing: Array<{ employeeId: string; type: LeaveType }>) {
    const { start, end } = periodFromKey(period);
    const ids = unique(missing.map((m) => m.employeeId));
    const employees = await client.employee.findMany({ where: { companyId, id: { in: ids } }, select: { id: true, joinedOn: true } });
    const allocations = await client.leaveAllocation.findMany({ where: { companyId, period } });
    const previous = await client.leaveBalance.findMany({ where: { companyId, employeeId: { in: ids }, period: previousPeriod(period) } });
    const joinedOn = new Map(employees.map((e) => [e.id, e.joinedOn]));
    const setDays = new Map(allocations.map((a) => [a.leaveTypeId, a.days]));
    const before = indexBy(previous, balanceKey);
    await client.leaveBalance.createMany({
      data: missing.filter((m) => joinedOn.has(m.employeeId)).map(({ employeeId, type }) => {
        const prev = before.get(balanceKey({ employeeId, leaveTypeId: type.id }));
        const carried = type.carryForward && prev ? Math.max(0, Math.min(type.maxCarryForward, available(prev))) : 0;
        const days = setDays.get(type.id) ?? defaultPeriodDays(type.annualQuota);
        return {
          companyId, employeeId, leaveTypeId: type.id, period,
          allocated: type.unlimited ? 0 : proratedForPeriod(days, start, end, joinedOn.get(employeeId)!),
          carriedForward: round1(carried),
        };
      }),
      skipDuplicates: true,
    });
  }

  async summary(companyId: string, employeeId: string, period: number) {
    const rows = await this.ensure(companyId, employeeId, period);
    return rows.map((b) => ({
      leaveTypeId: b.leaveTypeId,
      code: b.leaveType.code,
      name: b.leaveType.name,
      unlimited: b.leaveType.unlimited,
      isPaid: b.leaveType.isPaid,
      period: b.period,
      allocated: b.allocated,
      carriedForward: b.carriedForward,
      adjusted: b.adjusted,
      used: b.used,
      pending: b.pending,
      available: b.leaveType.unlimited ? null : available(b),
      total: round1(b.allocated + b.carriedForward + b.adjusted),
    }));
  }

  /**
   * HR sets how many days each leave type gives in a period. Existing balances for the period
   * are re-allocated (pro-rated for people who joined during it); used and pending days stay.
   */
  async setAllocations(companyId: string, period: number, items: Array<{ leaveTypeId: string; days: number }>) {
    const { start, end } = periodFromKey(period);
    await this.prisma.unscoped.$transaction(async (tx) => {
      // The balances of every leave type being set are read once.
      const balances = await tx.leaveBalance.findMany({
        where: { companyId, leaveTypeId: { in: items.map((i) => i.leaveTypeId) }, period, leaveType: { unlimited: false } },
        include: { employee: { select: { joinedOn: true } } },
      });
      const byType = groupBy(balances, (b) => b.leaveTypeId);
      for (const item of items) {
        await tx.leaveAllocation.upsert({
          where: { leaveTypeId_period: { leaveTypeId: item.leaveTypeId, period } },
          create: { companyId, leaveTypeId: item.leaveTypeId, period, days: item.days },
          update: { days: item.days },
        });
        const rows = byType.get(item.leaveTypeId) ?? [];
        // Nearly everyone gets the same number of days, so update them together.
        for (const [allocated, group] of groupBy(rows, (b) => proratedForPeriod(item.days, start, end, b.employee.joinedOn))) {
          await tx.leaveBalance.updateMany({ where: { id: { in: group.map((b) => b.id) } }, data: { allocated } });
        }
      }
    });
  }

  async allocations(companyId: string, period: number) {
    const types = await this.prisma.unscoped.leaveType.findMany({
      where: { companyId, isActive: true },
      include: { allocations: { where: { period } } },
      orderBy: { code: 'asc' },
    });
    return types.map((t) => ({
      leaveTypeId: t.id, code: t.code, name: t.name, unlimited: t.unlimited, annualQuota: t.annualQuota,
      days: t.unlimited ? null : (t.allocations[0]?.days ?? defaultPeriodDays(t.annualQuota)),
      isSet: !!t.allocations[0],
    }));
  }

  /** Makes other leave applications by the same person wait until this transaction ends. */
  async lockEmployee(tx: Tx, employeeId: string) {
    await (tx as unknown as PrismaService['unscoped']).$queryRaw`SELECT id FROM "Employee" WHERE id = ${employeeId} FOR NO KEY UPDATE`;
  }

  /** Locks the balance row for the rest of the transaction (prevents double-spending under concurrency). */
  async lockRow(tx: Tx, companyId: string, employeeId: string, leaveTypeId: string, period: number) {
    const client = tx as unknown as PrismaService['unscoped'];
    const lock = () => client.$queryRaw<unknown[]>`SELECT id FROM "LeaveBalance" WHERE "employeeId" = ${employeeId} AND "leaveTypeId" = ${leaveTypeId} AND period = ${period} FOR UPDATE`;
    if (!(await lock()).length) {
      await this.ensure(companyId, employeeId, period, tx);
      await lock();
    }
    return client.leaveBalance.findUniqueOrThrow({ where: { employeeId_leaveTypeId_period: { employeeId, leaveTypeId, period } } });
  }

  async move(tx: Tx, key: { employeeId: string; leaveTypeId: string; period: number }, delta: { pending?: number; used?: number; adjusted?: number }) {
    const client = tx as unknown as PrismaService['unscoped'];
    await client.leaveBalance.update({
      where: { employeeId_leaveTypeId_period: key },
      data: {
        ...(delta.pending ? { pending: { increment: delta.pending } } : {}),
        ...(delta.used ? { used: { increment: delta.used } } : {}),
        ...(delta.adjusted ? { adjusted: { increment: delta.adjusted } } : {}),
      },
    });
  }

  /** Leaves taken / pending / available per person for a period — employees and management alike. */
  async report(companyId: string, period: number) {
    const { start, end, label } = periodFromKey(period);
    const [people, types] = await Promise.all([
      this.prisma.unscoped.employee.findMany({
        where: { companyId, joinedOn: { lte: end }, OR: [{ exitedOn: null }, { exitedOn: { gte: start } }] },
        select: { id: true, code: true, firstName: true, lastName: true, department: { select: { name: true } }, user: { select: { role: true } } },
        orderBy: { code: 'asc' },
      }),
      this.prisma.unscoped.leaveType.findMany({ where: { companyId, isActive: true }, orderBy: { code: 'asc' }, select: { id: true, code: true, name: true, unlimited: true } }),
    ]);
    const balancesOf = await this.ensureMany(companyId, people.map((p) => p.id), period);
    const rows = people.map((p) => {
      const byType = indexBy(balancesOf.get(p.id) ?? [], (b) => b.leaveTypeId);
      const cells = types.map((t) => reportCell(t, byType.get(t.id)));
      return {
        employeeId: p.id, code: p.code, name: fullName(p), department: p.department.name, role: p.user?.role ?? null,
        types: cells,
        totalUsed: round1(sumBy(cells, (c) => c.used)),
        totalPending: round1(sumBy(cells, (c) => c.pending)),
      };
    });
    return { period, label, types, rows };
  }
}
