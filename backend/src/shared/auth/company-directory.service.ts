import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { TtlCache } from '../utils/ttl-cache';
import { entitlements } from './subscription';

const TTL_MS = 60_000;

/**
 * The company record (work policy, status, plan limits) is needed by nearly every request, so it
 * is remembered briefly. Whoever changes a company or a plan calls `forget` or `clear`.
 * Treat the returned object as read-only: it is shared between requests.
 */
@Injectable()
export class CompanyDirectory {
  private readonly cache = new TtlCache<Awaited<ReturnType<CompanyDirectory['load']>>>(TTL_MS);

  constructor(private readonly prisma: PrismaService) {}

  get(companyId: string) {
    return this.cache.get(companyId, () => this.load(companyId));
  }

  forget(companyId: string) {
    this.cache.delete(companyId);
  }

  clear() {
    this.cache.clear();
  }

  private async load(companyId: string) {
    const company = await this.prisma.unscoped.company.findUnique({ where: { id: companyId }, include: { plan: true } });
    if (!company) throw new NotFoundException('Company not found');
    return { ...company, plan: entitlements(company) };
  }
}
