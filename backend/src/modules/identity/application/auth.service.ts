import { BadRequestException, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import type { User } from '../../../generated/prisma/client';
import { fullName, MailService, navFor, permissionsFor, PrismaService, ROLE_LABELS, TRIAL_ENDED_MESSAGE, TRIAL_GRACE_DAYS, trialExpired } from '../../../shared';
import { AccessStateService } from '../../../shared/auth/access-state.service';
import { CompanyDirectory } from '../../../shared/auth/company-directory.service';
import { AuditService } from '../../audit';
import { hashPassword, isCommonPassword, isStrongPassword, PASSWORD_RULES, randomToken, sha256, verifyPassword } from '../domain/passwords';
import { TokenService } from './token.service';

const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;
const RESET_TOKEN_MINUTES = 30;
/** Reset e-mails one account can receive within RESET_TOKEN_MINUTES, so nobody can flood a mailbox. */
const MAX_RESET_MAILS = 3;
/** Compared against when the e-mail is unknown, so response time does not reveal which accounts exist. */
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser', 12);

interface RequestMeta { ip?: string; userAgent?: string }

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
    private readonly accessState: AccessStateService,
    private readonly companies: CompanyDirectory,
  ) {}

  async login(email: string, password: string, meta: RequestMeta) {
    const user = await this.prisma.unscoped.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    const invalid = new UnauthorizedException('Invalid email or password');
    if (!user) {
      await verifyPassword(password, DUMMY_HASH);
      throw invalid;
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const mins = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000);
      throw new UnauthorizedException(`Too many failed attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`);
    }
    if (!(await verifyPassword(password, user.passwordHash))) {
      await this.countFailedLogin(user);
      throw invalid;
    }
    if (!user.isActive) throw new UnauthorizedException('This account has been deactivated');
    await this.assertCompanyAccess(user);

    await this.prisma.unscoped.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } });
    const profile = await this.profile(user.id);
    const issued = await this.tokens.issue(user, profile.user.name, meta);
    return { issued, profile };
  }

  /** Counted by the database itself, so many guesses sent at the same moment cannot slip past the limit. */
  private async countFailedLogin(user: User) {
    const { failedLogins } = await this.prisma.unscoped.user.update({
      where: { id: user.id }, data: { failedLogins: { increment: 1 } }, select: { failedLogins: true },
    });
    if (failedLogins < MAX_FAILED_LOGINS) return;
    await this.prisma.unscoped.user.update({
      where: { id: user.id }, data: { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) },
    });
    await this.audit.record({ action: 'auth.locked', entity: 'User', entityId: user.id, companyId: user.companyId, summary: `Account locked after ${MAX_FAILED_LOGINS} failed sign-ins` });
  }

  async refresh(refreshToken: string, meta: RequestMeta) {
    const { userId, family } = await this.tokens.consume(refreshToken);
    const user = await this.prisma.unscoped.user.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) throw new UnauthorizedException('Session expired. Please sign in again.');
    await this.assertCompanyAccess(user);
    const profile = await this.profile(user.id);
    const issued = await this.tokens.issue(user, profile.user.name, meta, family);
    return { issued, profile };
  }

  logout(refreshToken: string | undefined) {
    return refreshToken ? this.tokens.revoke(refreshToken) : Promise.resolve();
  }

  /** Everything the frontend needs to render the shell for this user. */
  async profile(userId: string) {
    const user = await this.prisma.unscoped.user.findUniqueOrThrow({
      where: { id: userId },
      include: {
        employee: { select: { id: true, code: true, firstName: true, lastName: true, department: { select: { name: true } }, designation: { select: { name: true } } } },
      },
    });
    const permissions = permissionsFor(user.role, user.extraPermissions);
    const company = user.companyId ? await this.companies.get(user.companyId) : null;
    const name = user.employee ? fullName(user.employee) : (user.displayName ?? user.email);
    return {
      user: {
        id: user.id,
        email: user.email,
        name,
        role: user.role,
        roleLabel: ROLE_LABELS[user.role].label,
        mustChangePassword: user.mustChangePassword,
        employee: user.employee
          ? { id: user.employee.id, code: user.employee.code, department: user.employee.department.name, designation: user.employee.designation.name }
          : null,
      },
      company: company
        ? {
            id: company.id, code: company.code, name: company.name, status: company.status,
            trialEndsAt: company.trialEndsAt, trialGraceDays: TRIAL_GRACE_DAYS, timezone: company.timezone,
            plan: { code: company.plan.code, name: company.plan.name, modules: company.plan.modules }, noSubscription: company.noSubscription,
          }
        : null,
      permissions: [...permissions],
      nav: navFor(permissions, company?.plan.modules ?? null),
    };
  }

  /** Changes the password, signs out every other session and starts a fresh one for this device. */
  async changePassword(userId: string, current: string, next: string, meta: RequestMeta) {
    const user = await this.prisma.unscoped.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await verifyPassword(current, user.passwordHash))) throw new BadRequestException('Current password is incorrect');
    this.assertStrong(next);
    if (current === next) throw new BadRequestException('New password must be different from the current one');
    await this.prisma.unscoped.$transaction([
      this.prisma.unscoped.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(next), mustChangePassword: false } }),
      this.prisma.unscoped.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } }),
    ]);
    await this.tokens.revokeAllForUser(userId);
    this.accessState.invalidateUser(userId);
    await this.audit.record({ action: 'auth.password_changed', entity: 'User', entityId: userId, companyId: user.companyId });
    const profile = await this.profile(userId);
    const issued = await this.tokens.issue(user, profile.user.name, meta);
    return { issued, profile };
  }

  /** Always responds the same way so the endpoint cannot be used to discover accounts. */
  async forgotPassword(email: string) {
    const user = await this.prisma.unscoped.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (!user || !user.isActive) return;
    const recent = await this.prisma.unscoped.passwordResetToken.count({
      where: { userId: user.id, createdAt: { gt: new Date(Date.now() - RESET_TOKEN_MINUTES * 60_000) } },
    });
    if (recent >= MAX_RESET_MAILS) return;
    const token = randomToken();
    await this.prisma.unscoped.passwordResetToken.create({
      data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + RESET_TOKEN_MINUTES * 60_000) },
    });
    const link = `${process.env.APP_URL ?? 'http://localhost:5173'}/reset-password?token=${token}`;
    this.mail.send({
      to: user.email,
      subject: 'Reset your HRM Portal password',
      text: `We received a request to reset your password.\n\nOpen this link within ${RESET_TOKEN_MINUTES} minutes to choose a new one:\n${link}\n\nIf you did not ask for this, you can ignore this e-mail.`,
    });
  }

  async resetPassword(token: string, next: string) {
    this.assertStrong(next);
    const row = await this.prisma.unscoped.passwordResetToken.findUnique({ where: { tokenHash: sha256(token) } });
    if (!row || row.usedAt || row.expiresAt < new Date()) throw new BadRequestException('This reset link is invalid or has expired');
    await this.prisma.unscoped.$transaction([
      // Every older link stops working too, not just the one that was used.
      this.prisma.unscoped.passwordResetToken.updateMany({ where: { userId: row.userId, usedAt: null }, data: { usedAt: new Date() } }),
      this.prisma.unscoped.user.update({
        where: { id: row.userId },
        data: { passwordHash: await hashPassword(next), mustChangePassword: false, failedLogins: 0, lockedUntil: null },
      }),
    ]);
    await this.tokens.revokeAllForUser(row.userId);
    this.accessState.invalidateUser(row.userId);
  }

  private assertStrong(pw: string) {
    if (!isStrongPassword(pw)) throw new BadRequestException(`Password is too weak. ${PASSWORD_RULES}.`);
    if (isCommonPassword(pw)) throw new BadRequestException('This password is one of the first that attackers try. Choose a less common one.');
  }

  private async assertCompanyAccess(user: User) {
    if (!user.companyId) return;
    const company = await this.prisma.unscoped.company.findUnique({ where: { id: user.companyId }, select: { status: true, trialEndsAt: true } });
    if (!company || company.status === 'SUSPENDED') {
      throw new ForbiddenException('Company access is suspended. Contact the platform administrator.');
    }
    if (trialExpired(company.status, company.trialEndsAt)) throw new ForbiddenException(TRIAL_ENDED_MESSAGE);
  }
}
