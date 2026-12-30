import { ForbiddenException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type { Role } from '../../../generated/prisma/client';
import { bcryptCompare, bcryptHash, PrismaService, RequestContext, orNotFound } from '../../../shared';

/** Leadership oversees every project without a PIN. */
const OVERSIGHT_ROLES: Role[] = ['CEO', 'COO', 'CTO'];
const MAX_FAILED = 5;
const LOCK_MS = 15 * 60_000;

/**
 * Who may see a project's tasks. People on the project (its lead, members and anyone assigned
 * a task in it) and leadership see them directly; everyone else must enter the project's PIN.
 */
@Injectable()
export class ProjectAccessService {
  /** userId:projectId → failed PIN attempts (in memory; resets on restart) */
  private readonly failures = new Map<string, { count: number; lockedUntil: number }>();

  constructor(private readonly prisma: PrismaService, private readonly ctx: RequestContext) {}

  /** Project ids the caller is on (lead, member or assigned a task by the project). A private task to yourself does not count. */
  async myProjectIds(): Promise<string[]> {
    const me = this.ctx.actor.employeeId;
    if (!me) return [];
    const [members, led, tasks] = await Promise.all([
      this.prisma.db.projectMember.findMany({ where: { employeeId: me }, select: { projectId: true } }),
      this.prisma.db.project.findMany({ where: { leadId: me }, select: { id: true } }),
      this.prisma.db.task.findMany({ where: { assigneeId: me, projectId: { not: null }, isPrivate: false }, select: { projectId: true }, distinct: ['projectId'] }),
    ]);
    return [...new Set([...members.map((m) => m.projectId), ...led.map((p) => p.id), ...tasks.map((t) => t.projectId!)])];
  }

  hasOversight() {
    return OVERSIGHT_ROLES.includes(this.ctx.actor.role);
  }

  /** True when the caller is on the project or oversees all projects (no PIN needed). */
  async isInsider(projectId: string) {
    if (this.hasOversight()) return true;
    return (await this.myProjectIds()).includes(projectId);
  }

  /** Throws unless the caller is on the project or oversees all projects. A PIN only shows tasks; it does not allow changes. */
  async assertInsider(projectId: string, message = 'Only people on this project can change it') {
    if (!(await this.isInsider(projectId))) throw new ForbiddenException(message);
  }

  /** Throws unless the caller is an insider or supplied the project's correct PIN. */
  async assertCanView(projectId: string, pin?: string) {
    if (await this.isInsider(projectId)) return;
    if (!pin) throw new ForbiddenException({ message: 'Enter this project’s security PIN to see its tasks', code: 'PROJECT_PIN_REQUIRED' });
    await this.verifyPin(projectId, pin);
  }

  async verifyPin(projectId: string, pin: string) {
    const key = `${this.ctx.actor.userId}:${projectId}`;
    const f = this.failures.get(key);
    if (f && f.lockedUntil > Date.now()) {
      throw new HttpException(`Too many wrong PINs. Try again in ${Math.ceil((f.lockedUntil - Date.now()) / 60_000)} minute(s).`, HttpStatus.TOO_MANY_REQUESTS);
    }
    const project = orNotFound(await this.prisma.db.project.findUnique({ where: { id: projectId }, select: { pinHash: true } }), 'Project');
    if (!project.pinHash) throw new ForbiddenException({ message: 'This project has no PIN yet — ask its lead to set one', code: 'PROJECT_PIN_NOT_SET' });
    if (!(await bcryptCompare(pin, project.pinHash))) {
      const count = (f?.count ?? 0) + 1;
      this.failures.set(key, { count: count >= MAX_FAILED ? 0 : count, lockedUntil: count >= MAX_FAILED ? Date.now() + LOCK_MS : 0 });
      throw new ForbiddenException({ message: 'Wrong PIN', code: 'PROJECT_PIN_WRONG' });
    }
    this.failures.delete(key);
  }

  /** The project's lead, or a project manager on the project / with oversight, sets the PIN. */
  async setPin(projectId: string, pin: string) {
    const project = orNotFound(await this.prisma.db.project.findUnique({ where: { id: projectId }, select: { leadId: true } }), 'Project');
    const isLead = project.leadId === this.ctx.actor.employeeId;
    if (!isLead && !(await this.isInsider(projectId))) throw new ForbiddenException('Only the project lead or a manager on this project can set its PIN');
    await this.prisma.db.project.update({ where: { id: projectId }, data: { pinHash: await bcryptHash(pin, 10) } });
  }
}
