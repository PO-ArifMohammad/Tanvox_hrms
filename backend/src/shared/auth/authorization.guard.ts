import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Actor } from '../context/request-context';
import { AccessStateService } from './access-state.service';
import { IS_PUBLIC, PERMISSIONS, PLAN_MODULE } from './decorators';
import type { PlanModule } from './modules';

/** Global guard: enforces @RequireAny permissions and @PlanFeature subscription gates. */
@Injectable()
export class AuthorizationGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly accessState: AccessStateService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const actor: Actor | undefined = ctx.switchToHttp().getRequest().actor;
    if (!actor) return false;

    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS, targets);
    if (required?.length && !required.some((p) => actor.permissions.has(p))) {
      throw new ForbiddenException('You do not have permission to perform this action');
    }

    const feature = this.reflector.getAllAndOverride<PlanModule>(PLAN_MODULE, targets);
    if (feature && actor.companyId) {
      const state = await this.accessState.get(actor.userId);
      if (state.planModules && !state.planModules.includes(feature)) {
        throw new ForbiddenException(`Your subscription plan does not include the ${feature} module`);
      }
    }
    return true;
  }
}
