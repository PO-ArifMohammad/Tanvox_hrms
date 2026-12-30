import { BadRequestException, Injectable } from '@nestjs/common';
import { PLAN_MODULES, PrismaService } from '../../../shared';
import { AccessStateService } from '../../../shared/auth/access-state.service';
import { AuditService } from '../../audit';

export interface PlanInput {
  code?: string; name?: string; monthlyPrice?: number; maxEmployees?: number; modules?: string[]; features?: string[]; isActive?: boolean;
}

@Injectable()
export class PlansService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, private readonly accessState: AccessStateService) {}

  list() {
    return this.prisma.unscoped.plan.findMany({
      orderBy: { monthlyPrice: 'asc' },
      include: { _count: { select: { companies: { where: { noSubscription: false } } } } },
    });
  }

  async create(input: Required<Omit<PlanInput, 'isActive'>>) {
    this.assertModules(input.modules);
    const plan = await this.prisma.unscoped.plan.create({ data: { ...input, code: input.code.toUpperCase() } });
    await this.audit.record({ action: 'plan.created', entity: 'Plan', entityId: plan.id, summary: `Plan ${plan.name} created`, after: plan, companyId: null });
    return plan;
  }

  async update(id: string, input: PlanInput) {
    if (input.modules) this.assertModules(input.modules);
    const before = await this.prisma.unscoped.plan.findUniqueOrThrow({ where: { id } });
    if (input.maxEmployees !== undefined) {
      const over = await this.prisma.unscoped.company.findFirst({
        where: { planId: id, noSubscription: false, employees: { some: {} } },
        select: { name: true, _count: { select: { employees: { where: { status: { not: 'EXITED' } } } } } },
        orderBy: { employees: { _count: 'desc' } },
      });
      if (over && over._count.employees > input.maxEmployees) {
        throw new BadRequestException(`${over.name} already has ${over._count.employees} employees on this plan`);
      }
    }
    const { code: _ignored, ...data } = input;
    const plan = await this.prisma.unscoped.plan.update({ where: { id }, data });
    this.accessState.invalidateAll();
    await this.audit.record({ action: 'plan.updated', entity: 'Plan', entityId: id, summary: `Plan ${plan.name} updated`, before, after: plan, companyId: null });
    return plan;
  }

  private assertModules(modules: string[]) {
    const unknown = modules.filter((m) => !(PLAN_MODULES as readonly string[]).includes(m));
    if (unknown.length) throw new BadRequestException(`Unknown modules: ${unknown.join(', ')}`);
  }
}
