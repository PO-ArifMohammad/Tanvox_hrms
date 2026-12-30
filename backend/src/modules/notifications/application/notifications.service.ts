import { Injectable, Logger } from '@nestjs/common';
import { MailService, PrismaService, RequestContext, TtlCache, unique } from '../../../shared';

export interface NotifyInput {
  userIds: string[];
  companyId: string | null;
  type: string;
  title: string;
  body?: string;
  link?: string;
  /** Also send an e-mail (for decisions people must not miss) */
  email?: boolean;
}

const listKey = (userId: string, unreadOnly: boolean) => `${userId}:${unreadOnly ? 'unread' : 'all'}`;

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  /** Every open browser tab asks for this list regularly; it is re-read only after something changed. */
  private readonly lists = new TtlCache<Awaited<ReturnType<NotificationsService['load']>>>(30_000, 5_000);

  constructor(private readonly prisma: PrismaService, private readonly ctx: RequestContext, private readonly mail: MailService) {}

  async notify(input: NotifyInput) {
    const userIds = unique(input.userIds).filter(Boolean);
    if (!userIds.length) return;
    try {
      await this.prisma.unscoped.notification.createMany({
        data: userIds.map((userId) => ({ userId, companyId: input.companyId, type: input.type, title: input.title, body: input.body, link: input.link })),
      });
      userIds.forEach((id) => this.forget(id));
      if (input.email) {
        const users = await this.prisma.unscoped.user.findMany({ where: { id: { in: userIds }, isActive: true }, select: { email: true } });
        const url = `${process.env.APP_URL ?? 'http://localhost:5173'}${input.link ?? ''}`;
        users.forEach((u) => this.mail.send({ to: u.email, subject: input.title, text: `${input.body ?? input.title}\n\nOpen in HRM Portal: ${url}` }));
      }
    } catch (err) {
      this.logger.error(`Failed to deliver notification "${input.title}": ${(err as Error).message}`);
    }
  }

  list(unreadOnly: boolean) {
    const { userId } = this.ctx.actor;
    return this.lists.get(listKey(userId, unreadOnly), () => this.load(userId, unreadOnly));
  }

  private forget(userId: string) {
    this.lists.delete(listKey(userId, true));
    this.lists.delete(listKey(userId, false));
  }

  private async load(userId: string, unreadOnly: boolean) {
    const [items, unread] = await Promise.all([
      this.prisma.unscoped.notification.findMany({ where: { userId, ...(unreadOnly ? { readAt: null } : {}) }, orderBy: { createdAt: 'desc' }, take: 50 }),
      this.prisma.unscoped.notification.count({ where: { userId, readAt: null } }),
    ]);
    return { items, unread };
  }

  async markRead(id: string) {
    await this.setRead({ id });
  }

  async markAllRead() {
    await this.setRead({});
  }

  private async setRead(which: { id?: string }) {
    const { userId } = this.ctx.actor;
    await this.prisma.unscoped.notification.updateMany({ where: { ...which, userId, readAt: null }, data: { readAt: new Date() } });
    this.forget(userId);
  }
}
