import { Injectable } from '@nestjs/common';
import type { Role } from '../../generated/prisma/client';
import { PrismaService } from '../database/prisma.service';
import { TtlCache } from '../utils/ttl-cache';
import { CompanyDirectory } from './company-directory.service';

export interface AccessState {
  userActive: boolean;
  /** Current role; the one inside the access token may be out of date */
  role: Role | null;
  mustChangePassword: boolean;
  companyStatus: 'TRIAL' | 'ACTIVE' | 'SUSPENDED' | null;
  trialEndsAt: Date | null;
  planModules: string[] | null;
  /** Permissions granted to this user on top of their role */
  extraPermissions: string[];
}

const TTL_MS = 30_000;

/**
 * Short-lived cache of "can this user still act?" — user active flag, company status and
 * plan modules. Lets a suspension or deactivation take effect within seconds without a
 * database round-trip on every request.
 */
@Injectable()
export class AccessStateService {
  private readonly cache = new TtlCache<AccessState>(TTL_MS);

  constructor(private readonly prisma: PrismaService, private readonly companies: CompanyDirectory) {}

  get(userId: string): Promise<AccessState> {
    return this.cache.get(userId, () => this.load(userId));
  }

  private async load(userId: string): Promise<AccessState> {
    const user = await this.prisma.unscoped.user.findUnique({
      where: { id: userId },
      select: { isActive: true, role: true, mustChangePassword: true, extraPermissions: true, companyId: true },
    });
    const company = user?.companyId ? await this.companies.get(user.companyId) : null;
    return {
      userActive: !!user?.isActive,
      role: user?.role ?? null,
      mustChangePassword: !!user?.mustChangePassword,
      companyStatus: company?.status ?? null,
      trialEndsAt: company?.trialEndsAt ?? null,
      planModules: company?.plan.modules ?? null,
      extraPermissions: user?.extraPermissions ?? [],
    };
  }

  invalidateUser(userId: string) {
    this.cache.delete(userId);
  }

  /** Called when a company or plan changes — cheap enough to drop everything. */
  invalidateAll() {
    this.companies.clear();
    this.cache.clear();
  }
}
