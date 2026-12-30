import { ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ThrottlerGuard, type ThrottlerRequest } from '@nestjs/throttler';
import type { Request } from 'express';
import { IS_PUBLIC } from './decorators';

/**
 * Counts requests per signed-in user instead of per network address, so an office of many people
 * behind one internet connection does not share a single allowance. Public routes (sign-in,
 * password reset) and requests without a valid token are still counted per address.
 */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  @Inject(JwtService) private readonly jwt!: JwtService;

  protected override handleRequest(props: ThrottlerRequest): Promise<boolean> {
    return super.handleRequest({ ...props, getTracker: (req) => this.trackerFor(req as Request, props.context) });
  }

  private async trackerFor(req: Request, context: ExecutionContext): Promise<string> {
    const address = `ip:${req.ip}`;
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [context.getHandler(), context.getClass()]);
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    if (isPublic || scheme !== 'Bearer' || !token) return address;
    try {
      return `user:${(await this.jwt.verifyAsync<{ sub: string }>(token)).sub}`;
    } catch {
      return address;
    }
  }
}
