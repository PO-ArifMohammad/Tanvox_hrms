import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client';
import { PageQuery, paged, PrismaService, RequestContext, skipTake } from '../../../shared';

export interface AuditEntry {
  action: string;
  entity: string;
  entityId?: string | null;
  summary?: string;
  before?: unknown;
  after?: unknown;
  /** Defaults to the current actor's company */
  companyId?: string | null;
}

/** Append-only audit trail of security- and money-relevant changes. */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService, private readonly ctx: RequestContext) {}

  async record(entry: AuditEntry): Promise<void> {
    const actor = this.ctx.maybeActor;
    try {
      await this.prisma.unscoped.auditLog.create({
        data: {
          companyId: entry.companyId !== undefined ? entry.companyId : (actor?.companyId ?? null),
          actorUserId: actor?.userId ?? null,
          actorName: actor?.name ?? 'System',
          action: entry.action,
          entity: entry.entity,
          entityId: entry.entityId ?? null,
          summary: entry.summary,
          before: (entry.before ?? undefined) as Prisma.InputJsonValue | undefined,
          after: (entry.after ?? undefined) as Prisma.InputJsonValue | undefined,
          ip: actor?.ip,
        },
      });
    } catch (err) {
      // Auditing must not break the action being audited; surface loudly in logs instead.
      this.logger.error(`Failed to write audit entry ${entry.action}: ${(err as Error).message}`);
    }
  }

  /**
   * `companyId` scopes the trail to one tenant. `null` is the platform view:
   * platform-level events plus every change to a company record (status, plan, details).
   */
  async list(q: PageQuery & { entity?: string; companyId: string | null }) {
    const scope: Prisma.AuditLogWhereInput = q.companyId === null ? { OR: [{ companyId: null }, { entity: 'Company' }] } : { companyId: q.companyId };
    const search: Prisma.AuditLogWhereInput = q.search
      ? { OR: [{ action: { contains: q.search, mode: 'insensitive' } }, { summary: { contains: q.search, mode: 'insensitive' } }, { actorName: { contains: q.search, mode: 'insensitive' } }] }
      : {};
    const where: Prisma.AuditLogWhereInput = { AND: [scope, q.entity ? { entity: q.entity } : {}, search] };
    const [items, total] = await Promise.all([
      this.prisma.unscoped.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, ...skipTake(q) }),
      this.prisma.unscoped.auditLog.count({ where }),
    ]);
    return paged(items, total, q);
  }
}
