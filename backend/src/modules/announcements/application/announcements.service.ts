import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Prisma } from '../../../generated/prisma/client';
import { P, PrismaService, RequestContext, SequenceService, orNotFound } from '../../../shared';
import { AuditService } from '../../audit';
import { announcementAudience, notExpired } from '../domain/audience';
import { AnnouncementEvents, type AnnouncementEvent } from '../events';

export interface AnnouncementInput {
  title: string;
  body: string;
  departmentId?: string | null;
  pinned?: boolean;
  expiresAt?: string | null;
}

@Injectable()
export class AnnouncementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContext,
    private readonly sequences: SequenceService,
    private readonly audit: AuditService,
    private readonly events: EventEmitter2,
  ) {}

  async list(includeExpired = false) {
    const actor = this.ctx.actor;
    const canPublish = this.ctx.can(P.AnnouncementsPublish);
    const rows = await this.prisma.db.announcement.findMany({
      where: {
        AND: [
          announcementAudience(actor),
          includeExpired && canPublish ? {} : notExpired(),
        ],
      },
      include: {
        department: { select: { id: true, name: true } },
        reads: { where: { userId: actor.userId }, select: { readAt: true } },
        _count: { select: { reads: true } },
      },
      orderBy: [{ pinned: 'desc' }, { publishedAt: 'desc' }],
      take: 200,
    });
    return rows.map(({ reads, _count, ...a }) => ({ ...a, read: reads.length > 0, readCount: canPublish ? _count.reads : undefined }));
  }

  async create(input: AnnouncementInput) {
    const companyId = this.ctx.companyId;
    await this.assertDepartment(input.departmentId);
    const expiresAt = this.expiry(input.expiresAt);
    const actor = this.ctx.actor;
    const code = await this.sequences.code(companyId, 'AN', 3);
    const a = await this.prisma.db.announcement.create({
      data: {
        companyId, code, title: input.title.trim(), body: input.body.trim(), departmentId: input.departmentId ?? null,
        pinned: input.pinned ?? false, expiresAt,
        authorUserId: actor.userId, authorName: actor.name,
      },
    });
    await this.audit.record({ action: 'announcement.published', entity: 'Announcement', entityId: a.id, summary: a.title });
    await this.events.emitAsync(AnnouncementEvents.Published, {
      companyId, announcementId: a.id, title: a.title, departmentId: a.departmentId, authorUserId: actor.userId, pinned: a.pinned,
    } satisfies AnnouncementEvent);
    return a;
  }

  async update(id: string, input: Partial<AnnouncementInput>) {
    const before = await this.assertEditable(id);
    if (input.departmentId !== undefined) await this.assertDepartment(input.departmentId);
    const { expiresAt, ...rest } = input;
    return this.prisma.db.announcement.update({
      where: { id },
      data: { ...rest, ...(expiresAt !== undefined ? { expiresAt: this.expiry(expiresAt, before.expiresAt) } : {}) },
    });
  }

  async remove(id: string) {
    const a = await this.assertEditable(id);
    await this.prisma.db.announcement.delete({ where: { id } });
    await this.audit.record({ action: 'announcement.deleted', entity: 'Announcement', entityId: id, summary: a.title });
  }

  async markRead(id: string) {
    const exists = orNotFound(await this.prisma.db.announcement.findFirst({ where: { AND: [{ id }, announcementAudience(this.ctx.actor)] }, select: { id: true } }), 'Announcement');
    await this.prisma.db.announcementRead.upsert({
      where: { announcementId_userId: { announcementId: id, userId: this.ctx.actor.userId } },
      create: { announcementId: id, userId: this.ctx.actor.userId },
      update: {},
    });
  }

  /** End of the expiry day. It must be ahead, unless an already expired post is edited without touching its date. */
  private expiry(value: string | null | undefined, current?: Date | null): Date | null {
    if (!value) return null;
    const at = new Date(value.length === 10 ? `${value}T23:59:59Z` : value);
    const unchanged = current && current.toISOString().slice(0, 10) === at.toISOString().slice(0, 10);
    if (!unchanged && at <= new Date()) throw new BadRequestException('Expiry date cannot be in the past');
    return at;
  }

  /** Authors can edit their own posts; HR (org managers) can moderate any. */
  private async assertEditable(id: string) {
    const a = orNotFound(await this.prisma.db.announcement.findUnique({ where: { id } }), 'Announcement');
    if (a.authorUserId !== this.ctx.actor.userId && !this.ctx.can(P.OrgManage)) throw new ForbiddenException('You can only edit your own announcements');
    return a;
  }

  private async assertDepartment(departmentId?: string | null) {
    if (!departmentId) return;
    const d = await this.prisma.db.department.findUnique({ where: { id: departmentId }, select: { id: true } });
    if (!d) throw new BadRequestException('Department not found');
  }
}
