import { Injectable } from '@nestjs/common';
import { promises as fs } from 'node:fs';
import { join, resolve } from 'node:path';
import { countWhere, entitlements, MetricsService, PrismaService, sumBy } from '../../../shared';

const GROWTH_MONTHS = 6;

async function dirSize(path: string): Promise<number> {
  let total = 0;
  try {
    for (const entry of await fs.readdir(path, { withFileTypes: true })) {
      const p = join(path, entry.name);
      total += entry.isDirectory() ? await dirSize(p) : (await fs.stat(p)).size;
    }
  } catch {
    // Missing storage dir = nothing stored yet.
  }
  return total;
}

/** Super Admin analytics — every figure is measured or counted, nothing is hard-coded. */
@Injectable()
export class PlatformAnalyticsService {
  constructor(private readonly prisma: PrismaService, private readonly metrics: MetricsService) {}

  async overview() {
    const db = this.prisma.unscoped;
    const [rows, users, activeUsers30d, employees, plans] = await Promise.all([
      db.company.findMany({
        include: { plan: { select: { name: true, monthlyPrice: true, maxEmployees: true } }, _count: { select: { employees: { where: { status: 'ACTIVE' } }, users: true } } },
        orderBy: { name: 'asc' },
      }),
      db.user.count({ where: { isActive: true } }),
      db.user.count({ where: { isActive: true, lastLoginAt: { gte: new Date(Date.now() - 30 * 86_400_000) } } }),
      db.employee.count({ where: { status: 'ACTIVE' } }),
      db.plan.findMany({ include: { _count: { select: { companies: { where: { noSubscription: false } } } } }, orderBy: { monthlyPrice: 'asc' } }),
    ]);

    const companies = rows.map((c) => ({ ...c, plan: entitlements(c) }));
    const byStatus = Object.fromEntries((['ACTIVE', 'TRIAL', 'SUSPENDED'] as const).map((status) => [status, countWhere(companies, (c) => c.status === status)]));
    const mrr = sumBy(companies.filter((c) => c.status === 'ACTIVE'), (c) => c.plan.monthlyPrice);

    const growth = await this.growth(companies.map((c) => c.createdAt));

    return {
      companies: { total: companies.length, ...byStatus },
      users: { total: users, active30d: activeUsers30d },
      employees,
      mrr,
      plans: plans.map((p) => ({ id: p.id, name: p.name, monthlyPrice: p.monthlyPrice, companies: p._count.companies })),
      growth,
      utilisation: companies.map((c) => ({
        id: c.id, name: c.name, status: c.status, plan: c.plan.name, employees: c._count.employees, users: c._count.users,
        maxEmployees: c.plan.maxEmployees, utilisation: c.plan.maxEmployees === null ? 0 : Math.round((c._count.employees / c.plan.maxEmployees) * 100),
      })),
      system: { ...this.metrics.snapshot(), storageBytes: await dirSize(resolve(process.env.STORAGE_DIR ?? './storage')) },
    };
  }

  /** Totals at the end of each of the last 6 months, from creation dates. */
  private growth(companyDates: Date[]) {
    const now = new Date();
    return Promise.all(Array.from({ length: GROWTH_MONTHS }, async (_, i) => {
      const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - GROWTH_MONTHS + 2 + i, 1));
      return {
        label: new Date(monthEnd.getTime() - 1).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }),
        companies: countWhere(companyDates, (date) => date < monthEnd),
        users: await this.prisma.unscoped.user.count({ where: { createdAt: { lt: monthEnd } } }),
      };
    }));
  }
}
