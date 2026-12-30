import { Body, Controller, Get, HttpCode, Post, Req, Res, UnauthorizedException } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AllowTempPassword, Public, RequestContext } from '../../../shared';
import { usesHttps } from '../../../shared/config/env';
import { AuthService } from '../application/auth.service';
import type { IssuedTokens } from '../application/token.service';
import { ChangePasswordDto, ForgotPasswordDto, LoginDto, ResetPasswordDto } from './auth.dto';

const REFRESH_COOKIE = 'hrm_rt';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService, private readonly ctx: RequestContext) {}

  @Public()
  // Per network address: roomy enough for an office signing in together. Guessing one account's
  // password is stopped by the lockout after 5 wrong tries.
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { issued, profile } = await this.auth.login(dto.email, dto.password, this.meta(req));
    return this.respond(res, issued, profile);
  }

  /** Exchanges the httpOnly refresh cookie for a new access token (and rotates the cookie). */
  @Public()
  @Throttle({ default: { limit: 300, ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = req.cookies?.[REFRESH_COOKIE];
    if (!token) throw new UnauthorizedException('No active session');
    try {
      const { issued, profile } = await this.auth.refresh(token, this.meta(req));
      return this.respond(res, issued, profile);
    } catch (err) {
      this.clearCookie(res);
      throw err;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req.cookies?.[REFRESH_COOKIE]);
    this.clearCookie(res);
  }

  @ApiBearerAuth()
  @AllowTempPassword()
  @Get('me')
  me() {
    return this.auth.profile(this.ctx.actor.userId);
  }

  @ApiBearerAuth()
  @AllowTempPassword()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('change-password')
  @HttpCode(200)
  async changePassword(@Body() dto: ChangePasswordDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { issued, profile } = await this.auth.changePassword(this.ctx.actor.userId, dto.currentPassword, dto.newPassword, this.meta(req));
    return this.respond(res, issued, profile);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('forgot-password')
  @HttpCode(202)
  async forgot(@Body() dto: ForgotPasswordDto) {
    await this.auth.forgotPassword(dto.email);
    return { message: 'If that e-mail belongs to an account, a reset link is on its way.' };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('reset-password')
  @HttpCode(204)
  async reset(@Body() dto: ResetPasswordDto) {
    await this.auth.resetPassword(dto.token, dto.newPassword);
  }

  private respond(res: Response, issued: IssuedTokens, profile: Awaited<ReturnType<AuthService['profile']>>) {
    res.cookie(REFRESH_COOKIE, issued.refreshToken, {
      ...this.cookieOptions(),
      expires: issued.refreshExpiresAt,
    });
    return { accessToken: issued.accessToken, ...profile };
  }

  private clearCookie(res: Response) {
    res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
  }

  private cookieOptions() {
    return { httpOnly: true, secure: usesHttps(), sameSite: 'strict', path: '/api/auth' } as const;
  }

  private meta(req: Request) {
    return { ip: req.ip, userAgent: req.headers['user-agent'] };
  }
}
