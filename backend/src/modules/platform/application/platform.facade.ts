import { ConflictException, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client';
import { groupBy, PrismaService, type Tx, orNotFound } from '../../../shared';
import { AccessStateService } from '../../../shared/auth/access-state.service';
import { CompanyDirectory } from '../../../shared/auth/company-directory.service';

export type CompanyPolicy = {
  id: string; name: string; code: string; state: string; timezone: string;
  workStart: string; workEnd: string; lateGraceMinutes: number; halfDayMinutes: number; fullDayMinutes: number; weeklyOffs: number[];
  /** First month of the financial year (1–12) */
  fyStartMonth: number;
};

const CLEARABLE = ['legalName', 'phone', 'address', 'gstin', 'pan', 'tan', 'pfRegNo', 'esiRegNo'] as const;

/** An emptied optional field is stored as "not set". */
export function clearEmpty<T extends object>(data: T): T {
  const copy = { ...data } as Record<string, unknown>;
  for (const k of CLEARABLE) if (copy[k] === '') copy[k] = null;
  return copy as T;
}

/** Public API of the platform module: company records and plan limits. */
@Injectable()
export class PlatformFacade {
  constructor(private readonly prisma: PrismaService, private readonly accessState: AccessStateService, private readonly directory: CompanyDirectory) {}

  /** A company with what it may use: `plan` holds its real limits, also when it has no subscription. */
  company(companyId: string) {
    return this.directory.get(companyId);
  }

  async policy(companyId: string): Promise<CompanyPolicy> {
    const c = await this.company(companyId);
    return {
      id: c.id, name: c.name, code: c.code, state: c.state, timezone: c.timezone, workStart: c.workStart, workEnd: c.workEnd,
      lateGraceMinutes: c.lateGraceMinutes, halfDayMinutes: c.halfDayMinutes, fullDayMinutes: c.fullDayMinutes, weeklyOffs: c.weeklyOffs,
      fyStartMonth: c.fyStartMonth,
    };
  }

  async allCompanies(status?: Array<'TRIAL' | 'ACTIVE' | 'SUSPENDED'>) {
    return this.prisma.unscoped.company.findMany({ where: status ? { status: { in: status } } : {}, select: { id: true, timezone: true, name: true } });
  }

  /** Throws when the company's plan has no room for another active employee. */
  async assertRoomForEmployee(companyId: string) {
    const { plan } = await this.company(companyId);
    if (plan.maxEmployees === null) return;
    const headcount = await this.prisma.unscoped.employee.count({ where: { companyId, status: 'ACTIVE' } });
    if (headcount >= plan.maxEmployees) {
      throw new ConflictException(`Your ${plan.name} plan allows ${plan.maxEmployees} active employees. Ask the platform administrator to upgrade.`);
    }
  }

  /** For scheduled jobs that depend on "today": runs the callback once per timezone in use, not once per company. */
  async forEachTimezone(run: (timezone: string, companyIds: string[]) => Promise<void>, status?: Array<'TRIAL' | 'ACTIVE' | 'SUSPENDED'>) {
    for (const [timezone, companies] of groupBy(await this.allCompanies(status), (c) => c.timezone)) {
      await run(timezone, companies.map((c) => c.id));
    }
  }

  async updateCompanyProfile(companyId: string, data: Prisma.CompanyUpdateInput) {
    const updated = await this.prisma.unscoped.company.update({ where: { id: companyId }, data: clearEmpty(data) });
    this.directory.forget(companyId);
    return updated;
  }

  async createCompany(tx: Tx, data: Prisma.CompanyUncheckedCreateInput) {
    const client = tx as unknown as PrismaService['unscoped'];
    const company = await client.company.create({ data });
    await client.subscriptionHistory.create({ data: { companyId: company.id, planId: company.planId, note: 'Initial plan' } });
    return company;
  }

  async planByCode(code: string) {
    return this.prisma.unscoped.plan.findUnique({ where: { code } });
  }

  async plan(planId: string) {
    const plan = orNotFound(await this.prisma.unscoped.plan.findUnique({ where: { id: planId } }), 'Plan');
    return plan;
  }

  invalidateAccessCache() {
    this.accessState.invalidateAll();
  }
}
