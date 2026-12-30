import { BadRequestException, Injectable } from '@nestjs/common';
import type { CompanyStatus, Prisma } from '../../../generated/prisma/client';
import { entitlements, LEADERSHIP_ROLES, PageQuery, paged, PrismaService, skipTake, orNotFound } from '../../../shared';
import { AccessStateService } from '../../../shared/auth/access-state.service';
import { AuditService } from '../../audit';
import { clearEmpty } from './platform.facade';

const ACTIVE_EMPLOYEES = { where: { status: { not: 'EXITED' as const } } };

@Injectable()
export class CompaniesService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, private readonly accessState: AccessStateService) {}

  async list(q: PageQuery & { status?: CompanyStatus }) {
    const where: Prisma.CompanyWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.search ? { OR: [{ name: { contains: q.search, mode: 'insensitive' } }, { code: { contains: q.search, mode: 'insensitive' } }] } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.unscoped.company.findMany({
        where,
        include: { plan: { select: { id: true, name: true, code: true, maxEmployees: true } }, _count: { select: { employees: ACTIVE_EMPLOYEES, users: true } } },
        orderBy: { createdAt: 'desc' },
        ...skipTake(q),
      }),
      this.prisma.unscoped.company.count({ where }),
    ]);
    const items = rows.map(({ _count, ...c }) => ({ ...c, plan: entitlements(c), employeeCount: _count.employees, userCount: _count.users }));
    return paged(items, total, q);
  }

  async get(id: string) {
    const company = orNotFound(await this.prisma.unscoped.company.findUnique({
      where: { id },
      include: {
        plan: true,
        subscriptions: { include: { plan: { select: { name: true } } }, orderBy: { startedAt: 'desc' } },
        users: { where: { role: { in: [...LEADERSHIP_ROLES] } }, select: { id: true, email: true, role: true, isActive: true, lastLoginAt: true } },
        _count: { select: { employees: ACTIVE_EMPLOYEES, users: true } },
      },
    }), 'Company');
    const { _count, ...rest } = company;
    return { ...rest, plan: entitlements(company), employeeCount: _count.employees, userCount: _count.users };
  }

  async update(id: string, data: Prisma.CompanyUpdateInput) {
    const before = await this.get(id);
    const company = await this.prisma.unscoped.company.update({ where: { id }, data: clearEmpty(data) });
    this.accessState.invalidateAll();
    await this.audit.record({ action: 'company.updated', entity: 'Company', entityId: id, companyId: id, summary: `Company ${company.name} details updated`, before: { name: before.name }, after: data });
    return company;
  }

  async setStatus(id: string, status: CompanyStatus, reason?: string) {
    const before = await this.prisma.unscoped.company.findUniqueOrThrow({ where: { id } });
    if (before.status === status) return before;
    if (before.noSubscription && status === 'TRIAL') throw new BadRequestException(`${before.name} has no subscription, so it cannot be put on trial`);
    const company = await this.prisma.unscoped.company.update({
      where: { id },
      data: {
        status,
        ...(status === 'ACTIVE' ? { trialEndsAt: null } : {}),
        // Putting a company back on trial after its date has passed starts a new 14-day trial.
        ...(status === 'TRIAL' && (!before.trialEndsAt || before.trialEndsAt < new Date()) ? { trialEndsAt: new Date(Date.now() + 14 * 86_400_000) } : {}),
      },
    });
    if (status === 'SUSPENDED') {
      // Sign everyone out immediately.
      await this.prisma.unscoped.refreshToken.updateMany({ where: { user: { companyId: id }, revokedAt: null }, data: { revokedAt: new Date() } });
    }
    this.accessState.invalidateAll();
    await this.audit.record({
      action: `company.${status.toLowerCase()}`, entity: 'Company', entityId: id, companyId: id,
      summary: `${company.name}: ${before.status} → ${status}${reason ? ` (${reason})` : ''}`,
    });
    return company;
  }

  async changePlan(id: string, planId: string, note?: string) {
    const [company, plan] = await Promise.all([this.get(id), this.prisma.unscoped.plan.findUnique({ where: { id: planId } })]);
    if (!plan || !plan.isActive) throw new BadRequestException('Plan is not available');
    if (company.noSubscription) throw new BadRequestException(`${company.name} has no subscription, so it has no plan to change`);
    if (company.planId === planId) return company;
    if (company.employeeCount > plan.maxEmployees) {
      throw new BadRequestException(`${company.name} has ${company.employeeCount} employees; the ${plan.name} plan allows ${plan.maxEmployees}.`);
    }
    await this.prisma.unscoped.$transaction([
      this.prisma.unscoped.subscriptionHistory.updateMany({ where: { companyId: id, endedAt: null }, data: { endedAt: new Date() } }),
      this.prisma.unscoped.subscriptionHistory.create({ data: { companyId: id, planId, note } }),
      this.prisma.unscoped.company.update({ where: { id }, data: { planId } }),
    ]);
    this.accessState.invalidateAll();
    await this.audit.record({ action: 'company.plan_changed', entity: 'Company', entityId: id, companyId: id, summary: `${company.name}: ${company.plan.name} → ${plan.name}` });
    return this.get(id);
  }
}
