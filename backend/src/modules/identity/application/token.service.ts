import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'node:crypto';
import type { User } from '../../../generated/prisma/client';
import { PrismaService } from '../../../shared';
import type { AccessTokenPayload } from '../../../shared/auth/jwt-auth.guard';
import { randomToken, sha256 } from '../domain/passwords';

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
}

/**
 * Short-lived JWT access tokens + opaque, rotating refresh tokens stored hashed.
 * Presenting an already-rotated refresh token is treated as theft: the whole token
 * family is revoked and the user must sign in again.
 */
@Injectable()
export class TokenService {
  private readonly ttlDays = Number(process.env.REFRESH_TOKEN_TTL_DAYS ?? 7);

  constructor(private readonly jwt: JwtService, private readonly prisma: PrismaService) {}

  async issue(user: User, displayName: string, meta: { ip?: string; userAgent?: string }, family: string = randomUUID()): Promise<IssuedTokens> {
    const payload: AccessTokenPayload = {
      sub: user.id, role: user.role, email: user.email, name: displayName, cid: user.companyId, eid: user.employeeId,
    };
    const accessToken = await this.jwt.signAsync(payload);
    const refreshToken = randomToken();
    const refreshExpiresAt = new Date(Date.now() + this.ttlDays * 86_400_000);
    await this.prisma.unscoped.refreshToken.create({
      data: { userId: user.id, tokenHash: sha256(refreshToken), family, expiresAt: refreshExpiresAt, ip: meta.ip, userAgent: meta.userAgent?.slice(0, 255) },
    });
    return { accessToken, refreshToken, refreshExpiresAt };
  }

  /** Validates and consumes a refresh token, returning the owning user id and token family. */
  async consume(refreshToken: string): Promise<{ userId: string; family: string }> {
    const row = await this.prisma.unscoped.refreshToken.findUnique({ where: { tokenHash: sha256(refreshToken) } });
    if (!row) throw new UnauthorizedException('Session expired. Please sign in again.');
    if (row.revokedAt) {
      await this.revokeFamily(row.family);
      throw new UnauthorizedException('Session expired. Please sign in again.');
    }
    if (row.expiresAt < new Date()) throw new UnauthorizedException('Session expired. Please sign in again.');
    // Only one of two simultaneous uses may win; the other is treated like a stolen token.
    const { count } = await this.prisma.unscoped.refreshToken.updateMany({ where: { id: row.id, revokedAt: null }, data: { revokedAt: new Date() } });
    if (!count) {
      await this.revokeFamily(row.family);
      throw new UnauthorizedException('Session expired. Please sign in again.');
    }
    return { userId: row.userId, family: row.family };
  }

  async revoke(refreshToken: string) {
    await this.prisma.unscoped.refreshToken.updateMany({ where: { tokenHash: sha256(refreshToken), revokedAt: null }, data: { revokedAt: new Date() } });
  }

  async revokeFamily(family: string) {
    await this.prisma.unscoped.refreshToken.updateMany({ where: { family, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  async revokeAllForUser(userId: string) {
    await this.prisma.unscoped.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
  }
}
