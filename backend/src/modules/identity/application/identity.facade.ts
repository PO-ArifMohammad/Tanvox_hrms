import { ConflictException, Injectable } from '@nestjs/common';
import type { Role } from '../../../generated/prisma/client';
import { MailService, PrismaService, type Tx } from '../../../shared';
import { AccessStateService } from '../../../shared/auth/access-state.service';
import { generateTempPassword, hashPassword } from '../domain/passwords';
import { TokenService } from './token.service';

export interface CreatedAccount {
  userId: string;
  email: string;
  /** Shown exactly once to the creating admin; the user must change it on first sign-in. */
  tempPassword: string;
}

/** Public API of the identity module for other modules (employees, onboarding, notifications). */
@Injectable()
export class IdentityFacade {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly accessState: AccessStateService,
    private readonly mail: MailService,
  ) {}

  async createAccount(
    input: { email: string; role: Role; companyId: string; employeeId: string; name: string },
    tx?: Tx,
  ): Promise<CreatedAccount> {
    const client = (tx ?? this.prisma.unscoped) as PrismaService['unscoped'];
    const email = input.email.trim().toLowerCase();
    if (await client.user.findUnique({ where: { email } })) {
      throw new ConflictException(`A login already exists for ${email}`);
    }
    const tempPassword = generateTempPassword();
    const user = await client.user.create({
      data: { email, role: input.role, companyId: input.companyId, employeeId: input.employeeId, passwordHash: await hashPassword(tempPassword), mustChangePassword: true },
    });
    return { userId: user.id, email, tempPassword };
  }

  sendWelcome(account: CreatedAccount, name: string, companyName: string) {
    this.mail.send({
      to: account.email,
      subject: `Your ${companyName} HRM Portal account`,
      text: `Hi ${name},\n\nAn account has been created for you on the ${companyName} HRM Portal.\n\nSign in at ${process.env.APP_URL ?? 'http://localhost:5173'} with:\n  E-mail: ${account.email}\n  Temporary password: ${account.tempPassword}\n\nYou will be asked to choose your own password on first sign-in.`,
    });
  }

  async setActiveForEmployee(employeeId: string, isActive: boolean) {
    const user = await this.prisma.unscoped.user.findUnique({ where: { employeeId } });
    if (!user) return;
    await this.prisma.unscoped.user.update({ where: { id: user.id }, data: { isActive } });
    if (!isActive) await this.tokens.revokeAllForUser(user.id);
    this.accessState.invalidateUser(user.id);
  }

  /** Throws when another login already uses this e-mail. */
  async assertEmailFree(email: string, employeeId: string) {
    const other = await this.prisma.unscoped.user.findUnique({ where: { email: email.trim().toLowerCase() }, select: { employeeId: true } });
    if (other && other.employeeId !== employeeId) throw new ConflictException(`A login already exists for ${email.trim().toLowerCase()}`);
  }

  async updateEmailForEmployee(employeeId: string, email: string) {
    await this.prisma.unscoped.user.updateMany({ where: { employeeId }, data: { email: email.trim().toLowerCase() } });
  }

  async setRoleForEmployee(employeeId: string, role: Role) {
    const user = await this.prisma.unscoped.user.findUnique({ where: { employeeId } });
    if (!user || user.role === role) return;
    await this.prisma.unscoped.user.update({ where: { id: user.id }, data: { role } });
    // Role is embedded in the access token; force a fresh sign-in so it takes effect.
    await this.tokens.revokeAllForUser(user.id);
    this.accessState.invalidateUser(user.id);
  }

  /** Grant or remove an individual permission (e.g. announcements.publish). */
  async setExtraPermission(employeeId: string, permission: string, enabled: boolean) {
    const user = await this.prisma.unscoped.user.findUnique({ where: { employeeId } });
    if (!user) return null;
    const next = new Set(user.extraPermissions);
    if (enabled) next.add(permission);
    else next.delete(permission);
    await this.prisma.unscoped.user.update({ where: { id: user.id }, data: { extraPermissions: [...next] } });
    this.accessState.invalidateUser(user.id);
    return [...next];
  }

  async resetToTempPassword(employeeId: string): Promise<CreatedAccount | null> {
    const user = await this.prisma.unscoped.user.findUnique({ where: { employeeId } });
    if (!user) return null;
    const tempPassword = generateTempPassword();
    await this.prisma.unscoped.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(tempPassword), mustChangePassword: true, failedLogins: 0, lockedUntil: null },
    });
    await this.prisma.unscoped.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } });
    await this.tokens.revokeAllForUser(user.id);
    this.accessState.invalidateUser(user.id);
    return { userId: user.id, email: user.email, tempPassword };
  }

  async accountFor(employeeId: string) {
    return this.prisma.unscoped.user.findUnique({
      where: { employeeId },
      select: { id: true, email: true, role: true, isActive: true, lastLoginAt: true, mustChangePassword: true, extraPermissions: true },
    });
  }

  /** employeeId → userId, for routing notifications. */
  async userIdsForEmployees(employeeIds: string[]): Promise<Map<string, string>> {
    if (!employeeIds.length) return new Map();
    const users = await this.prisma.unscoped.user.findMany({
      where: { employeeId: { in: employeeIds }, isActive: true },
      select: { id: true, employeeId: true },
    });
    return new Map(users.map((u) => [u.employeeId!, u.id]));
  }

  async userIdsWithRoles(companyId: string, roles: Role[]): Promise<string[]> {
    const users = await this.prisma.unscoped.user.findMany({ where: { companyId, role: { in: roles }, isActive: true }, select: { id: true } });
    return users.map((u) => u.id);
  }

  async activeUserIdsInCompany(companyId: string, employeeIds?: string[]): Promise<string[]> {
    const users = await this.prisma.unscoped.user.findMany({
      where: { companyId, isActive: true, ...(employeeIds ? { employeeId: { in: employeeIds } } : {}) },
      select: { id: true },
    });
    return users.map((u) => u.id);
  }

  async roleOfEmployee(employeeId: string): Promise<Role | null> {
    const user = await this.prisma.unscoped.user.findUnique({ where: { employeeId }, select: { role: true } });
    return user?.role ?? null;
  }
}
