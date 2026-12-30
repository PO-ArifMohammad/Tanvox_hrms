import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import type { Employee } from '../../../generated/prisma/client';
import { canCreateLogin, dateOnly, orNotFound, P, PrismaService, readableDate, RequestContext, ROLE_LABELS, todayIn } from '../../../shared';
import { AuditService } from '../../audit';
import { IdentityFacade } from '../../identity';
import { OrganizationFacade } from '../../organization';
import { PlatformFacade } from '../../platform';
import { EmployeeEvents, type EmployeeExitedEvent } from '../events';
import { LoginPolicyService } from './login-policy.service';

/** Everything that changes whether, and how, an existing employee can sign in: status, exit, password, extra access. */
@Injectable()
export class EmployeeLifecycleService {
  private readonly logger = new Logger(EmployeeLifecycleService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContext,
    private readonly identity: IdentityFacade,
    private readonly org: OrganizationFacade,
    private readonly platform: PlatformFacade,
    private readonly audit: AuditService,
    private readonly events: EventEmitter2,
    private readonly logins: LoginPolicyService,
  ) {}

  async setStatus(id: string, status: 'ACTIVE' | 'INACTIVE') {
    if (id === this.ctx.actor.employeeId) throw new BadRequestException('You cannot change your own status');
    const e = await this.find(id);
    if (e.status === 'EXITED') throw new BadRequestException('Exited employees cannot be reactivated');
    await this.logins.assertControlsLogin(id, `${status === 'ACTIVE' ? 'activate' : 'deactivate'} them`);
    if (status === 'ACTIVE' && e.status !== 'ACTIVE') await this.platform.assertRoomForEmployee(this.ctx.companyId);
    await this.prisma.db.employee.update({ where: { id }, data: { status } });
    await this.identity.setActiveForEmployee(id, status === 'ACTIVE');
    await this.audit.record({ action: `employee.${status.toLowerCase()}`, entity: 'Employee', entityId: id, summary: `${e.code} marked ${status}` });
  }

  /**
   * Records someone's last working day. They keep working and signing in until that day has
   * passed; `completeDueExits` then closes the login. A day already past takes effect at once.
   */
  async exit(id: string, exitedOn: string, reason: string) {
    if (id === this.ctx.actor.employeeId) throw new BadRequestException('You cannot process your own exit');
    const e = await this.find(id);
    if (e.status === 'EXITED') throw new BadRequestException('Employee has already exited');
    await this.logins.assertControlsLogin(id, 'record their exit');
    const exitDate = dateOnly(exitedOn);
    if (exitDate < e.joinedOn) throw new BadRequestException('Exit date cannot be before the joining date');
    const updated = await this.prisma.db.employee.update({ where: { id }, data: { exitedOn: exitDate, exitReason: reason } });
    const { timezone } = await this.org.policy(this.ctx.companyId);
    if (exitDate >= todayIn(timezone)) {
      await this.audit.record({ action: 'employee.exit_scheduled', entity: 'Employee', entityId: id, summary: `${e.code} last working day ${exitedOn}: ${reason}` });
      return;
    }
    await this.completeExit(updated);
  }

  /** Withdraws a recorded exit while the person is still working. */
  async cancelExit(id: string) {
    const e = await this.find(id);
    if (e.status === 'EXITED') throw new BadRequestException('This employee has already left');
    if (!e.exitedOn) throw new BadRequestException('No exit is scheduled for this employee');
    await this.logins.assertControlsLogin(id, 'cancel their exit');
    await this.prisma.db.employee.update({ where: { id }, data: { exitedOn: null, exitReason: null } });
    await this.audit.record({ action: 'employee.exit_cancelled', entity: 'Employee', entityId: id, summary: `${e.code} exit on ${readableDate(e.exitedOn)} cancelled` });
  }

  /** Closes the accounts of people whose last working day has passed. */
  @Cron(CronExpression.EVERY_HOUR)
  async completeDueExits() {
    await this.platform.forEachTimezone(async (timezone, companyIds) => {
      const due = await this.prisma.unscoped.employee.findMany({ where: { companyId: { in: companyIds }, status: { not: 'EXITED' }, exitedOn: { lt: todayIn(timezone) } } });
      for (const e of due) {
        await this.completeExit(e).catch((err: Error) => this.logger.error(`Could not complete the exit of ${e.code}: ${err.message}`));
      }
    });
  }

  private async completeExit(e: Employee) {
    const done = await this.prisma.unscoped.$transaction(async (tx) => {
      const { count } = await tx.employee.updateMany({ where: { id: e.id, status: { not: 'EXITED' } }, data: { status: 'EXITED' } });
      // Re-point direct reports to the leaver's manager so nobody is orphaned.
      if (count) await tx.employee.updateMany({ where: { companyId: e.companyId, managerId: e.id }, data: { managerId: e.managerId } });
      return count > 0;
    });
    if (!done) return;
    await this.identity.setActiveForEmployee(e.id, false);
    await this.events.emitAsync(EmployeeEvents.Exited, { companyId: e.companyId, employeeId: e.id, exitedOn: e.exitedOn! } satisfies EmployeeExitedEvent);
    await this.audit.record({ companyId: e.companyId, action: 'employee.exited', entity: 'Employee', entityId: e.id, summary: `${e.code} exited on ${readableDate(e.exitedOn!)}: ${e.exitReason ?? ''}` });
  }

  /** HR picks which employees may post announcements (on top of roles that already can). */
  async setAnnouncementAccess(id: string, enabled: boolean) {
    const e = await this.find(id);
    const perms = await this.identity.setExtraPermission(id, P.AnnouncementsPublish, enabled);
    if (!perms) throw new NotFoundException('This employee has no login');
    await this.audit.record({ action: enabled ? 'employee.announcements_granted' : 'employee.announcements_revoked', entity: 'Employee', entityId: id, summary: `${e.code} ${enabled ? 'can now' : 'can no longer'} post announcements` });
    return { extraPermissions: perms };
  }

  async resetPassword(id: string) {
    // Logins are looked up across companies, so first make sure this person is in the caller's company.
    await this.find(id);
    const role = await this.identity.roleOfEmployee(id);
    if (role && !canCreateLogin(this.ctx.actor.role, role)) {
      throw new ForbiddenException(`You cannot reset a ${ROLE_LABELS[role].label}'s password — ask the person who creates those logins`);
    }
    const account = await this.identity.resetToTempPassword(id);
    if (!account) throw new NotFoundException('This employee has no login');
    await this.audit.record({ action: 'employee.password_reset', entity: 'Employee', entityId: id, summary: `Temporary password issued for ${account.email}` });
    return account;
  }

  private async find(id: string) {
    return orNotFound(await this.prisma.db.employee.findUnique({ where: { id } }), 'Employee');
  }
}
