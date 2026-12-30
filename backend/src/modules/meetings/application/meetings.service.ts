import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import type { InviteResponse, Meeting, Prisma } from '../../../generated/prisma/client';
import { P, PrismaService, RequestContext, SequenceService, fullName, orNotFound } from '../../../shared';
import { EmployeesFacade } from '../../employees';
import { MeetingEvents, type MeetingEvent } from '../events';
import { toIcs } from './ics';

export interface MeetingInput {
  title: string;
  agenda?: string | null;
  startAt: string;
  endAt: string;
  location?: string | null;
  meetingUrl?: string | null;
  participantIds: string[];
}

const PERSON = { select: { id: true, code: true, firstName: true, lastName: true, email: true } } as const;
const INCLUDE = { host: PERSON, participants: { include: { employee: PERSON } } } satisfies Prisma.MeetingInclude;

type MeetingRange = 'upcoming' | 'past' | 'all';

function timingFilter(range: MeetingRange, now: Date): Prisma.MeetingWhereInput {
  switch (range) {
    case 'upcoming':
      return { endAt: { gte: now }, status: 'SCHEDULED' };
    case 'past':
      return { OR: [{ endAt: { lt: now } }, { status: { not: 'SCHEDULED' } }] };
    case 'all':
      return {};
  }
}

@Injectable()
export class MeetingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContext,
    private readonly sequences: SequenceService,
    private readonly employees: EmployeesFacade,
    private readonly events: EventEmitter2,
  ) {}

  async list(range: MeetingRange = 'all', scope: 'mine' | 'all' = 'mine') {
    const me = this.ctx.employeeId;
    const seeAll = scope === 'all' && this.ctx.can(P.MeetingsViewAll);
    const now = new Date();
    const visibility: Prisma.MeetingWhereInput = seeAll ? {} : { OR: [{ hostId: me }, { participants: { some: { employeeId: me } } }] };
    const where: Prisma.MeetingWhereInput = { AND: [visibility, timingFilter(range, now)] };
    const rows = await this.prisma.db.meeting.findMany({ where, include: INCLUDE, orderBy: { startAt: range === 'past' ? 'desc' : 'asc' }, take: 200 });
    return rows.map((m) => this.view(m));
  }

  async get(id: string) {
    const m = orNotFound(await this.prisma.db.meeting.findUnique({ where: { id }, include: INCLUDE }), 'Meeting');
    this.assertVisible(m);
    return this.view(m);
  }

  async create(input: MeetingInput) {
    const companyId = this.ctx.companyId;
    const hostId = this.ctx.employeeId;
    const { startAt, endAt } = this.assertTimes(input.startAt, input.endAt, true);
    const participantIds = [...new Set(input.participantIds.filter((id) => id !== hostId))];
    if (!participantIds.length) throw new BadRequestException('Invite at least one participant');
    await this.employees.assertActive(companyId, participantIds);
    const code = await this.sequences.code(companyId, 'MTG', 3);
    const m = await this.prisma.db.meeting.create({
      data: {
        companyId, code, title: input.title.trim(), agenda: input.agenda, startAt, endAt, location: input.location, meetingUrl: input.meetingUrl,
        hostId, createdByUserId: this.ctx.actor.userId,
        participants: { create: participantIds.map((employeeId) => ({ companyId, employeeId })) },
      },
      include: INCLUDE,
    });
    await this.emit(MeetingEvents.Scheduled, m, participantIds);
    return this.view(m);
  }

  async update(id: string, input: Partial<MeetingInput>) {
    const m = await this.assertHost(id);
    if (m.status !== 'SCHEDULED') throw new BadRequestException('Only scheduled meetings can be changed');
    const times = input.startAt || input.endAt ? this.assertTimes(input.startAt ?? m.startAt.toISOString(), input.endAt ?? m.endAt.toISOString(), true) : null;
    const { participantIds, startAt: _s, endAt: _e, ...rest } = input;
    const updated = await this.prisma.db.$transaction(async (tx) => {
      if (participantIds) {
        const ids = [...new Set(participantIds.filter((pid) => pid !== m.hostId))];
        if (!ids.length) throw new BadRequestException('Invite at least one participant');
        await this.employees.assertActive(this.ctx.companyId, ids);
        await tx.meetingParticipant.deleteMany({ where: { meetingId: id, employeeId: { notIn: ids } } });
        await tx.meetingParticipant.createMany({ data: ids.map((employeeId) => ({ companyId: this.ctx.companyId, meetingId: id, employeeId })), skipDuplicates: true });
      }
      // A new time needs a new answer from everyone.
      if (times) await tx.meetingParticipant.updateMany({ where: { meetingId: id }, data: { response: 'PENDING' } });
      return tx.meeting.update({ where: { id }, data: { ...rest, ...(times ?? {}) }, include: INCLUDE });
    });
    await this.emit(MeetingEvents.Updated, updated, updated.participants.map((p) => p.employeeId));
    return this.view(updated);
  }

  async cancel(id: string) {
    const m = await this.assertHost(id);
    if (m.status !== 'SCHEDULED') throw new BadRequestException('This meeting is not scheduled');
    const updated = await this.prisma.db.meeting.update({ where: { id }, data: { status: 'CANCELLED' }, include: INCLUDE });
    await this.emit(MeetingEvents.Cancelled, updated, updated.participants.map((p) => p.employeeId));
    return this.view(updated);
  }

  async respond(id: string, response: InviteResponse) {
    const me = this.ctx.employeeId;
    const p = await this.prisma.db.meetingParticipant.findUnique({ where: { meetingId_employeeId: { meetingId: id, employeeId: me } } });
    if (!p) throw new NotFoundException('You are not invited to this meeting');
    await this.prisma.db.meetingParticipant.update({ where: { id: p.id }, data: { response } });
    return this.get(id);
  }

  async ics(id: string) {
    const m = orNotFound(await this.prisma.db.meeting.findUnique({ where: { id }, include: INCLUDE }), 'Meeting');
    this.assertVisible(m);
    const name = (e: { firstName: string; lastName: string }) => fullName(e);
    return toIcs({
      id: m.id, title: m.title, agenda: m.agenda, startAt: m.startAt, endAt: m.endAt, location: m.location, meetingUrl: m.meetingUrl,
      hostEmail: m.host.email, hostName: name(m.host), cancelled: m.status === 'CANCELLED',
      attendees: m.participants.map((p) => ({ name: name(p.employee), email: p.employee.email })),
    });
  }

  @Cron(CronExpression.EVERY_10_MINUTES)
  async completeFinished() {
    await this.prisma.unscoped.meeting.updateMany({ where: { status: 'SCHEDULED', endAt: { lt: new Date() } }, data: { status: 'COMPLETED' } });
  }

  private view(m: Meeting & { participants: Array<{ employeeId: string; response: InviteResponse }> }) {
    const me = this.ctx.actor.employeeId;
    // Reflect completion immediately, even between cron sweeps.
    const status = m.status === 'SCHEDULED' && m.endAt < new Date() ? 'COMPLETED' : m.status;
    return { ...m, status, isHost: m.hostId === me, myResponse: m.participants.find((p) => p.employeeId === me)?.response ?? null };
  }

  private assertTimes(start: string, end: string, future: boolean) {
    const startAt = new Date(start);
    const endAt = new Date(end);
    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) throw new BadRequestException('Invalid date/time');
    if (endAt <= startAt) throw new BadRequestException('End time must be after the start time');
    if (endAt.getTime() - startAt.getTime() > 12 * 3_600_000) throw new BadRequestException('Meetings can be at most 12 hours long');
    if (future && startAt.getTime() < Date.now() - 5 * 60_000) throw new BadRequestException('Meetings cannot be scheduled in the past');
    return { startAt, endAt };
  }

  private async assertHost(id: string) {
    const m = orNotFound(await this.prisma.db.meeting.findUnique({ where: { id } }), 'Meeting');
    if (m.hostId !== this.ctx.actor.employeeId) throw new ForbiddenException('Only the host can change this meeting');
    return m;
  }

  private assertVisible(m: Meeting & { participants: Array<{ employeeId: string }> }) {
    if (this.ctx.can(P.MeetingsViewAll)) return;
    const me = this.ctx.actor.employeeId;
    if (m.hostId === me || m.participants.some((p) => p.employeeId === me)) return;
    throw new ForbiddenException('You are not part of this meeting');
  }

  private async emit(name: string, m: Meeting, participantIds: string[]) {
    await this.events.emitAsync(name, {
      companyId: m.companyId, meetingId: m.id, title: m.title, startAt: m.startAt, hostId: m.hostId, participantIds, actorUserId: this.ctx.actor.userId,
    } satisfies MeetingEvent);
  }
}
