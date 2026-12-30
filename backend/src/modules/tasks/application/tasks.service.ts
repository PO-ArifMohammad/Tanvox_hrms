import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import type { Prisma, Priority, Task, TaskStatus } from '../../../generated/prisma/client';
import { dateOnly, orNotFound, P, PrismaService, RequestContext, SequenceService, todayIn } from '../../../shared';
import { EmployeesFacade } from '../../employees';
import { OrganizationFacade } from '../../organization';
import { PlatformFacade } from '../../platform';
import { ProjectAccessService } from '../../projects';
import { nextTaskState } from '../domain/task-progress';
import { TaskEvents, type TaskEvent } from '../events';

export interface TaskInput {
  title: string;
  description?: string | null;
  projectId?: string | null;
  assigneeId?: string;
  dueDate: string;
  priority?: Priority;
  /** Self task visible only to its creator */
  isPrivate?: boolean;
}

export interface TaskQuery {
  /** mine = assigned to / created by me · team (= all) = me and everyone reporting to me */
  scope?: 'mine' | 'team' | 'all';
  projectId?: string;
  assigneeId?: string;
  status?: TaskStatus;
}

const INCLUDE = {
  assignee: { select: { id: true, code: true, firstName: true, lastName: true } },
  project: { select: { id: true, code: true, name: true } },
  _count: { select: { comments: true } },
} satisfies Prisma.TaskInclude;

const NOT_ON_PROJECT = 'You can only add tasks to projects you are on';

@Injectable()
export class TasksService {
  private readonly logger = new Logger(TasksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContext,
    private readonly sequences: SequenceService,
    private readonly employees: EmployeesFacade,
    private readonly org: OrganizationFacade,
    private readonly platform: PlatformFacade,
    private readonly events: EventEmitter2,
    private readonly access: ProjectAccessService,
  ) {}

  /**
   * Task visibility:
   *  - a project's tasks: for people on the project (and leadership), others need its PIN;
   *  - team view (leads / managers): tasks of everyone reporting to them;
   *  - otherwise: tasks assigned to or created by me.
   * Self (private) tasks are only ever visible to the person who created them.
   */
  async list(q: TaskQuery, pin?: string) {
    const me = this.ctx.actor.employeeId;
    const mineOrMyPrivate: Prisma.TaskWhereInput[] = [{ createdByUserId: this.ctx.actor.userId }, ...(me ? [{ assigneeId: me, isPrivate: false }] : [])];
    let where: Prisma.TaskWhereInput;
    if (q.projectId) {
      await this.access.assertCanView(q.projectId, pin);
      where = { projectId: q.projectId, OR: [{ isPrivate: false }, { createdByUserId: this.ctx.actor.userId }] };
    } else if ((q.scope === 'team' || q.scope === 'all') && this.canSeeTeam()) {
      const team = me ? await this.employees.reportIds(this.ctx.companyId, me) : [];
      where = { OR: [...mineOrMyPrivate, { assigneeId: { in: team }, isPrivate: false }] };
    } else {
      where = { OR: mineOrMyPrivate };
    }
    return this.prisma.db.task.findMany({
      where: {
        AND: [
          where,
          q.assigneeId ? { assigneeId: q.assigneeId } : {},
          q.status ? { status: q.status } : {},
        ],
      },
      include: INCLUDE,
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
    });
  }

  private canSeeTeam() {
    return this.ctx.can(P.TasksManage) || this.ctx.can(P.TeamView);
  }

  async get(id: string, pin?: string) {
    const task = orNotFound(await this.prisma.db.task.findUnique({ where: { id }, include: { ...INCLUDE, comments: { orderBy: { createdAt: 'asc' } } } }), 'Task');
    await this.assertVisible(task, pin);
    return task;
  }

  async create(input: TaskInput) {
    const companyId = this.ctx.companyId;
    const assigneeId = input.assigneeId ?? this.ctx.employeeId;
    const canAssign = this.ctx.can(P.TasksManage);
    if (assigneeId !== this.ctx.actor.employeeId && !canAssign) {
      throw new ForbiddenException('You can only create tasks for yourself');
    }
    // Employees' own tasks are private; managers can choose to keep a self task private.
    const isPrivate = assigneeId === this.ctx.actor.employeeId && (input.isPrivate ?? !canAssign);
    if (input.projectId) await this.access.assertInsider(input.projectId, NOT_ON_PROJECT);
    await this.employees.assertActive(companyId, [assigneeId]);
    if (input.projectId) await this.assertProject(input.projectId);
    const due = dateOnly(input.dueDate);
    const today = await this.today();
    const code = await this.sequences.code(companyId, 'TSK', 4);
    const task = await this.prisma.db.task.create({
      data: {
        companyId, code, title: input.title.trim(), description: input.description, projectId: input.projectId ?? null, assigneeId,
        createdByUserId: this.ctx.actor.userId, isPrivate, dueDate: due, priority: input.priority ?? 'MEDIUM', status: due < today ? 'DELAYED' : 'TODO',
      },
      include: INCLUDE,
    });
    if (assigneeId !== this.ctx.actor.employeeId) await this.emit(TaskEvents.Assigned, task);
    return task;
  }

  /**
   * Assignees may move their task and report progress. Editing what the task *is*
   * (title, assignee, due date, priority) is reserved for managers and the creator.
   */
  async update(id: string, input: Partial<TaskInput> & { status?: TaskStatus; progress?: number }) {
    const task = await this.find(id);
    await this.assertVisible(task);
    if (input.isPrivate !== undefined && task.createdByUserId !== this.ctx.actor.userId) throw new ForbiddenException('Only the creator can change who sees this task');
    const isOwner = this.ctx.can(P.TasksManage) || task.createdByUserId === this.ctx.actor.userId;
    const definitional = ['title', 'description', 'projectId', 'assigneeId', 'dueDate', 'priority', 'isPrivate'] as const;
    if (!isOwner && definitional.some((k) => input[k] !== undefined)) {
      throw new ForbiddenException('Only the task owner or a manager can change these details');
    }
    if (input.assigneeId && input.assigneeId !== task.assigneeId) {
      if (task.isPrivate) throw new BadRequestException('A private task cannot be reassigned — make it visible first');
      if (!this.ctx.can(P.TasksManage) && input.assigneeId !== this.ctx.actor.employeeId) throw new ForbiddenException('You cannot reassign this task');
      await this.employees.assertActive(this.ctx.companyId, [input.assigneeId]);
    }
    if (input.projectId) await this.assertProject(input.projectId);
    // Moving a task into a project, or making a private one visible there, needs the same access as adding it.
    const projectId = input.projectId === undefined ? task.projectId : input.projectId;
    if (projectId && (projectId !== task.projectId || (task.isPrivate && input.isPrivate === false))) await this.access.assertInsider(projectId, NOT_ON_PROJECT);

    const today = await this.today();
    const due = input.dueDate ? dateOnly(input.dueDate) : task.dueDate;
    const { status, progress } = nextTaskState(task, input, due, today);

    const { dueDate: _d, ...rest } = input;
    const updated = await this.prisma.db.task.update({
      where: { id },
      data: { ...rest, dueDate: due, status, progress, completedAt: status === 'COMPLETED' ? (task.completedAt ?? new Date()) : null },
      include: INCLUDE,
    });
    if (input.assigneeId && input.assigneeId !== task.assigneeId) await this.emit(TaskEvents.Assigned, updated);
    if (status === 'COMPLETED' && task.status !== 'COMPLETED') await this.emit(TaskEvents.Completed, updated);
    return updated;
  }

  async remove(id: string, pin?: string) {
    const task = await this.find(id);
    await this.assertVisible(task, pin);
    if (!this.ctx.can(P.TasksManage) && task.createdByUserId !== this.ctx.actor.userId) throw new ForbiddenException('Only the creator or a manager can delete this task');
    await this.prisma.db.task.delete({ where: { id } });
  }

  async comment(id: string, body: string) {
    const task = await this.find(id);
    await this.assertVisible(task);
    const actor = this.ctx.actor;
    const c = await this.prisma.db.taskComment.create({ data: { companyId: this.ctx.companyId, taskId: id, authorUserId: actor.userId, authorName: actor.name, body: body.trim() } });
    await this.emit(TaskEvents.Commented, task, body);
    return c;
  }

  /** Hourly sweep so boards and reports show overdue work as Delayed even if nobody touched it. */
  @Cron(CronExpression.EVERY_HOUR)
  async markOverdue() {
    await this.platform.forEachTimezone(async (timezone, companyIds) => {
      const { count } = await this.prisma.unscoped.task.updateMany({
        where: { companyId: { in: companyIds }, status: { in: ['TODO', 'IN_PROGRESS'] }, dueDate: { lt: todayIn(timezone) } },
        data: { status: 'DELAYED' },
      });
      if (count) this.logger.log(`${timezone}: ${count} task(s) marked delayed`);
    }, ['ACTIVE', 'TRIAL']);
  }

  private async find(id: string) {
    return orNotFound(await this.prisma.db.task.findUnique({ where: { id } }), 'Task');
  }

  private async assertVisible(task: Task, pin?: string) {
    const actor = this.ctx.actor;
    if (task.createdByUserId === actor.userId) return;
    // Private tasks don't exist for anyone but their creator.
    if (task.isPrivate) throw new NotFoundException('Task not found');
    if (task.assigneeId === actor.employeeId) return;
    if (this.canSeeTeam() && actor.employeeId) {
      const team = await this.employees.reportIds(this.ctx.companyId, actor.employeeId);
      if (team.includes(task.assigneeId)) return;
    }
    if (task.projectId) return this.access.assertCanView(task.projectId, pin);
    throw new ForbiddenException('This task is not assigned to you');
  }

  private async assertProject(projectId: string) {
    const p = await this.prisma.db.project.findUnique({ where: { id: projectId }, select: { status: true } });
    if (!p) throw new BadRequestException('Project not found');
    if (p.status === 'COMPLETED') throw new BadRequestException('Cannot add tasks to a completed project');
  }

  private async today() {
    return todayIn((await this.org.policy(this.ctx.companyId)).timezone);
  }

  private async emit(name: string, task: Task, comment?: string) {
    await this.events.emitAsync(name, {
      companyId: task.companyId, taskId: task.id, code: task.code, title: task.title, assigneeId: task.assigneeId,
      createdByUserId: task.createdByUserId, actorUserId: this.ctx.actor.userId, actorName: this.ctx.actor.name, comment,
    } satisfies TaskEvent);
  }
}
