import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { ClsService } from 'nestjs-cls';
import { PrismaClient } from '../../generated/prisma/client';
import { currentCompanyIdFrom } from '../context/request-context';
import { connectionOptions } from './connection';
import { tenantScopeExtension } from './tenant-scope.extension';

function createClients(databaseUrl: string, getCompanyId: () => string | null) {
  // Hosted poolers (e.g. Supabase Supavisor) close idle connections on their side. Retire idle
  // connections early, keep the socket alive, and fail fast on connect so a dropped connection is
  // replaced instead of being reused ("Server has closed the connection", P1017).
  const adapter = new PrismaPg({
    ...connectionOptions(databaseUrl),
    max: Number(process.env.DATABASE_POOL_MAX ?? 10),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000,
    keepAlive: true,
  });
  // The default limit of 5 s is too short for payroll and imports when the database is in another region.
  const base = new PrismaClient({ adapter, transactionOptions: { maxWait: 10_000, timeout: 30_000 } });
  const scoped = base.$extends(tenantScopeExtension(getCompanyId));
  return { base, scoped };
}

/** Tenant-scoped client type — what application code should use. */
export type Db = ReturnType<typeof createClients>['scoped'];
/** Transaction client handed to `db.$transaction(async (tx) => …)`. */
export type Tx = Parameters<Parameters<Db['$transaction']>[0]>[0];

/**
 * Owns the connection pool and exposes two views of it:
 *  - `db`      tenant-scoped (default for all module code)
 *  - `unscoped` raw client for platform-level work (Super Admin, auth lookups, jobs)
 */
@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  readonly db: Db;
  readonly unscoped: PrismaClient;

  constructor(cls: ClsService) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not set');
    const { base, scoped } = createClients(url, () => currentCompanyIdFrom(cls));
    this.unscoped = base;
    this.db = scoped;
  }

  async onModuleInit() {
    await this.unscoped.$connect();
    this.logger.log('Database connected');
  }

  async onModuleDestroy() {
    await this.unscoped.$disconnect();
  }
}
