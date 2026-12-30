import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import type { Role } from '../../generated/prisma/client';

/** The authenticated caller, resolved once per request by the JWT guard. */
export interface Actor {
  userId: string;
  role: Role;
  email: string;
  name: string;
  companyId: string | null;
  employeeId: string | null;
  permissions: ReadonlySet<string>;
  ip?: string;
}

const ACTOR_KEY = 'actor';

/**
 * Request-scoped context backed by AsyncLocalStorage (nestjs-cls). Anything running
 * inside a request — services, repositories, the Prisma tenant extension — can read
 * the actor without it being threaded through every call.
 */
@Injectable()
export class RequestContext {
  constructor(private readonly cls: ClsService) {}

  setActor(actor: Actor) {
    this.cls.set(ACTOR_KEY, actor);
  }

  /** The actor, or undefined outside an authenticated request (jobs, seeds, public routes). */
  get maybeActor(): Actor | undefined {
    return this.cls.isActive() ? this.cls.get<Actor>(ACTOR_KEY) : undefined;
  }

  get actor(): Actor {
    const actor = this.maybeActor;
    if (!actor) throw new UnauthorizedException();
    return actor;
  }

  /** Company of the current actor. Throws for platform users, who have none. */
  get companyId(): string {
    const id = this.actor.companyId;
    if (!id) throw new UnauthorizedException('This action requires a company account');
    return id;
  }

  /** Employee record of the current actor. Throws when the user is not an employee. */
  get employeeId(): string {
    const id = this.actor.employeeId;
    if (!id) throw new UnauthorizedException('This action requires an employee profile');
    return id;
  }

  can(permission: string): boolean {
    return this.maybeActor?.permissions.has(permission) ?? false;
  }
}

/** Read by the Prisma tenant extension. Kept separate so the extension does not depend on DI. */
export function currentCompanyIdFrom(cls: ClsService): string | null {
  if (!cls.isActive()) return null;
  const actor = cls.get<Actor | undefined>(ACTOR_KEY);
  return actor?.companyId ?? null;
}
