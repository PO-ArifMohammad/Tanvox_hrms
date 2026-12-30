import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import type { Role } from '../../../generated/prisma/client';
import { canChangeRole, canCreateLogin, CREATES_LOGINS_FOR, P, RequestContext, ROLE_LABELS } from '../../../shared';
import { IdentityFacade } from '../../identity';

/** Who may create, change or close whose login. See CREATES_LOGINS_FOR. */
@Injectable()
export class LoginPolicyService {
  constructor(private readonly ctx: RequestContext, private readonly identity: IdentityFacade) {}

  assertCanCreateLogin(role: Role) {
    const actor = this.ctx.actor.role;
    if (canCreateLogin(actor, role)) return;
    const allowed = (CREATES_LOGINS_FOR[actor] ?? []).map((r) => ROLE_LABELS[r].label);
    throw new ForbiddenException(
      allowed.length
        ? `As ${ROLE_LABELS[actor].label} you can create logins for: ${allowed.join(', ')}. A ${ROLE_LABELS[role].label} login is created by someone else.`
        : 'You cannot create logins',
    );
  }

  /** A login belongs to whoever creates that kind of login: HR for staff, COO for HR, CEO for the other leaders. */
  async assertControlsLogin(employeeId: string, action: string) {
    const role = await this.identity.roleOfEmployee(employeeId);
    if (role ? canCreateLogin(this.ctx.actor.role, role) : this.ctx.can(P.EmployeesManage)) return;
    throw new ForbiddenException(role ? `You cannot ${action} — only the person who creates ${ROLE_LABELS[role].label} logins can` : 'Only HR can do this');
  }

  /** Checks a move to another role; the caller must be responsible for both roles. */
  async assertCanChangeRole(employeeId: string, role: Role) {
    const current = await this.identity.roleOfEmployee(employeeId);
    if (!current || current === role) return;
    if (employeeId === this.ctx.actor.employeeId) throw new BadRequestException('You cannot change your own role');
    if (canChangeRole(this.ctx.actor.role, current, role)) return;
    throw new ForbiddenException(`You cannot move a ${ROLE_LABELS[current].label} to ${ROLE_LABELS[role].label} — the person who creates those logins can`);
  }
}
