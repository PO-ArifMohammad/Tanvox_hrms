import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import type { Role } from '../../generated/prisma/client';
import { RequestContext, type Actor } from '../context/request-context';
import { AccessStateService } from './access-state.service';
import { IS_PUBLIC, TEMP_PASSWORD_OK } from './decorators';
import { permissionsFor } from './permissions';
import { TRIAL_ENDED_MESSAGE, trialExpired } from './trial';

export interface AccessTokenPayload {
  sub: string;
  role: Role;
  email: string;
  name: string;
  cid: string | null;
  eid: string | null;
}

/** Global guard: authenticates the bearer token and publishes the actor to the request context. */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly context: RequestContext,
    private readonly accessState: AccessStateService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest<Request & { actor?: Actor }>();
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : undefined;
    if (!token) throw new UnauthorizedException('Missing access token');

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token);
    } catch {
      throw new UnauthorizedException('Access token is invalid or expired');
    }

    const state = await this.accessState.get(payload.sub);
    if (!state.userActive || !state.role) throw new UnauthorizedException('Account is deactivated');
    if (state.companyStatus === 'SUSPENDED') throw new ForbiddenException('Company access is suspended. Contact the platform administrator.');
    if (trialExpired(state.companyStatus, state.trialEndsAt)) throw new ForbiddenException(TRIAL_ENDED_MESSAGE);
    if (state.mustChangePassword && !this.reflector.getAllAndOverride<boolean>(TEMP_PASSWORD_OK, [ctx.getHandler(), ctx.getClass()])) {
      throw new ForbiddenException({ message: 'Choose your own password before using the portal', code: 'PASSWORD_CHANGE_REQUIRED' });
    }

    const actor: Actor = {
      userId: payload.sub,
      role: state.role,
      email: payload.email,
      name: payload.name,
      companyId: payload.cid,
      employeeId: payload.eid,
      permissions: permissionsFor(state.role, state.extraPermissions),
      ip: req.ip,
    };
    req.actor = actor;
    this.context.setActor(actor);
    return true;
  }
}
