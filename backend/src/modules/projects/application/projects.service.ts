import { BadRequestException, Injectable } from '@nestjs/common';
import type { ProjectStatus } from '../../../generated/prisma/client';
import { dateOnly, PrismaService, RequestContext, SequenceService, todayIn, orNotFound } from '../../../shared';
import { AuditService } from '../../audit';
import { EmployeesFacade } from '../../employees';
import { OrganizationFacade } from '../../organization';
import { ProjectAccessService } from './project-access.service';

export interface ProjectInput {
  name: string;
  description?: string | null;
  leadId: string;
  startDate: string;
  deadline: string;
  status?: ProjectStatus;
  progressOverride?: number | null;
  memberIds?: string[];
}

const PERSON = { select: { id: true, code: true, firstName: true, lastName: true } } as const;

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContext,
    private readonly sequences: SequenceService,
    private readonly employees: EmployeesFacade,
    private readonly org: OrganizationFacade,
    private readonly audit: AuditService,
    private readonly access: ProjectAccessService,
  ) {}

  async list(status?: ProjectStatus) {
    const projects = await this.prisma.db.project.findMany({
      where: status ? { status } : {},
      include: { lead: PERSON, _count: { select: { members: true } }, tasks: { select: { status: true, progress: true } } },
      orderBy: [{ status: 'asc' }, { deadline: 'asc' }],
    });
    const today = await this.today();
    const mine = new Set(await this.access.myProjectIds());
    const oversight = this.access.hasOversight();
    return projects.map(({ tasks, _count, pinHash, ...p }) => ({
      ...p, memberCount: _count.members, ...this.health(p, tasks, today),
      pinSet: !!pinHash, isInsider: oversight || mine.has(p.id),
    }));
  }

  /** Project details; its tasks are included only for insiders or with the right PIN. */
  async get(id: string, pin?: string) {
    const p = orNotFound(await this.prisma.db.project.findUnique({
      where: { id },
      include: {
        lead: PERSON,
        members: { include: { employee: { select: { ...PERSON.select, designation: { select: { name: true } } } } }, orderBy: { addedAt: 'asc' } },
        tasks: { where: { isPrivate: false }, include: { assignee: PERSON }, orderBy: [{ status: 'asc' }, { dueDate: 'asc' }] },
      },
    }), 'Project');
    const insider = await this.access.isInsider(id);
    let unlocked = insider;
    if (!insider && pin) {
      await this.access.verifyPin(id, pin);
      unlocked = true;
    }
    const { pinHash, tasks, ...rest } = p;
    return {
      ...rest, ...this.health(p, tasks, await this.today()),
      tasks: unlocked ? tasks : [], tasksLocked: !unlocked, pinSet: !!pinHash, isInsider: insider,
    };
  }

  async create(input: ProjectInput) {
    const companyId = this.ctx.companyId;
    this.assertDates(input.startDate, input.deadline);
    // The creator joins the project so it shows up as theirs.
    const creator = this.ctx.actor.employeeId;
    const memberIds = [...new Set([input.leadId, ...(input.memberIds ?? []), ...(creator ? [creator] : [])])];
    await this.employees.assertActive(companyId, memberIds);
    const roleOf = (employeeId: string) => {
      switch (employeeId) {
        case input.leadId:
          return 'Lead';
        case creator:
          return 'Manager';
        default:
          return 'Member';
      }
    };
    const code = await this.sequences.code(companyId, 'PRJ', 3);
    const project = await this.prisma.db.project.create({
      data: {
        companyId, code, name: input.name.trim(), description: input.description, leadId: input.leadId,
        startDate: dateOnly(input.startDate), deadline: dateOnly(input.deadline), status: input.status ?? 'PLANNING',
        progressOverride: input.progressOverride ?? null,
        members: { create: memberIds.map((employeeId) => ({ companyId, employeeId, role: roleOf(employeeId) })) },
      },
    });
    await this.audit.record({ action: 'project.created', entity: 'Project', entityId: project.id, summary: `${code} ${project.name}` });
    const { pinHash: _p, ...safe } = project;
    return safe;
  }

  async update(id: string, input: Partial<ProjectInput>) {
    const before = orNotFound(await this.prisma.db.project.findUnique({ where: { id } }), 'Project');
    await this.access.assertInsider(id);
    if (input.startDate || input.deadline) this.assertDates(input.startDate ?? before.startDate.toISOString().slice(0, 10), input.deadline ?? before.deadline.toISOString().slice(0, 10));
    if (input.leadId) await this.employees.assertActive(this.ctx.companyId, [input.leadId]);
    const { memberIds: _m, startDate, deadline, ...rest } = input;
    const updated = await this.prisma.db.project.update({
      where: { id },
      data: { ...rest, ...(startDate ? { startDate: dateOnly(startDate) } : {}), ...(deadline ? { deadline: dateOnly(deadline) } : {}) },
    });
    if (input.leadId) {
      // One lead per project: whoever led it before stays on as a member.
      await this.prisma.db.projectMember.updateMany({ where: { projectId: id, role: 'Lead', employeeId: { not: input.leadId } }, data: { role: 'Member' } });
      await this.saveMember(id, input.leadId, 'Lead');
    }
    await this.audit.record({ action: 'project.updated', entity: 'Project', entityId: id, summary: `${before.code} updated`, after: input });
    const { pinHash: _p, ...safe } = updated;
    return safe;
  }

  async addMember(projectId: string, employeeId: string, role = 'Member') {
    await this.employees.assertActive(this.ctx.companyId, [employeeId]);
    const project = orNotFound(await this.prisma.db.project.findUnique({ where: { id: projectId }, select: { leadId: true } }), 'Project');
    await this.access.assertInsider(projectId, 'Only people on this project can change its team');
    if (project.leadId === employeeId) throw new BadRequestException('This person is already the project lead');
    if (role.toLowerCase() === 'lead') throw new BadRequestException('Change the project lead by editing the project');
    return this.saveMember(projectId, employeeId, role);
  }

  private saveMember(projectId: string, employeeId: string, role: string) {
    return this.prisma.db.projectMember.upsert({
      where: { projectId_employeeId: { projectId, employeeId } },
      create: { companyId: this.ctx.companyId, projectId, employeeId, role },
      update: { role },
    });
  }

  async removeMember(projectId: string, employeeId: string) {
    const project = orNotFound(await this.prisma.db.project.findUnique({ where: { id: projectId } }), 'Project');
    await this.access.assertInsider(projectId, 'Only people on this project can change its team');
    if (project.leadId === employeeId) throw new BadRequestException('Assign a new lead before removing the current one');
    await this.prisma.db.projectMember.deleteMany({ where: { projectId, employeeId } });
  }

  /** Progress is derived from tasks unless a manual override is set; overdue projects are flagged. */
  private health(p: { status: ProjectStatus; deadline: Date; progressOverride: number | null }, tasks: Array<{ status: string; progress: number }>, today: Date) {
    const taskProgress = tasks.length ? Math.round(tasks.reduce((s, t) => s + (t.status === 'COMPLETED' ? 100 : t.progress), 0) / tasks.length) : 0;
    const progress = p.status === 'COMPLETED' ? 100 : (p.progressOverride ?? taskProgress);
    const overdue = p.deadline < today && p.status !== 'COMPLETED';
    return {
      progress,
      effectiveStatus: overdue && p.status !== 'ON_HOLD' ? ('DELAYED' as ProjectStatus) : p.status,
      taskCounts: {
        total: tasks.length,
        completed: tasks.filter((t) => t.status === 'COMPLETED').length,
        delayed: tasks.filter((t) => t.status === 'DELAYED').length,
      },
    };
  }

  private assertDates(start: string, deadline: string) {
    if (deadline < start) throw new BadRequestException('Deadline must be after the start date');
  }

  private async today() {
    const policy = await this.org.policy(this.ctx.companyId);
    return todayIn(policy.timezone);
  }

  /** Projects for task forms and the task-list project picker, flagged with whether a PIN is needed. */
  async options() {
    const projects = await this.prisma.db.project.findMany({ where: { status: { notIn: ['COMPLETED'] } }, select: { id: true, code: true, name: true, pinHash: true }, orderBy: { name: 'asc' } });
    const mine = new Set(await this.access.myProjectIds());
    const oversight = this.access.hasOversight();
    return projects.map(({ pinHash, ...p }) => ({ ...p, pinSet: !!pinHash, isInsider: oversight || mine.has(p.id) }));
  }

  async setPin(id: string, pin: string) {
    await this.access.setPin(id, pin);
    await this.audit.record({ action: 'project.pin_set', entity: 'Project', entityId: id, summary: 'Project security PIN set' });
  }

  async unlock(id: string, pin: string) {
    await this.access.verifyPin(id, pin);
  }
}
