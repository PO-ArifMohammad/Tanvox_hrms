import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthorizationGuard } from './shared/auth/authorization.guard';
import { JwtAuthGuard } from './shared/auth/jwt-auth.guard';
import { UserThrottlerGuard } from './shared/auth/user-throttler.guard';
import { ContextModule } from './shared/context/context.module';
import { DatabaseModule } from './shared/database/database.module';
import { MetricsInterceptor } from './shared/metrics/metrics.service';
import { SharedModule } from './shared/shared.module';
import { AnnouncementsModule } from './modules/announcements';
import { AttendanceModule } from './modules/attendance';
import { AuditModule } from './modules/audit';
import { EmployeesModule } from './modules/employees';
import { ExpensesModule } from './modules/expenses';
import { IdentityModule } from './modules/identity';
import { LeaveModule } from './modules/leave';
import { MeetingsModule } from './modules/meetings';
import { NotificationsModule } from './modules/notifications';
import { OnboardingModule } from './modules/onboarding';
import { OrganizationModule } from './modules/organization';
import { PayrollModule } from './modules/payroll';
import { PlatformModule } from './modules/platform';
import { ProjectsModule } from './modules/projects';
import { ReportingModule } from './modules/reporting';
import { TasksModule } from './modules/tasks';
import { TicketsModule } from './modules/tickets';

/**
 * Composition root of the modular monolith.
 *
 * Each feature lives in src/modules/<name> and exposes its public API only through
 * index.ts. Modules call each other through exported facades (synchronous queries) or
 * domain events (side effects). test/architecture.spec.ts enforces the boundaries.
 */
@Module({
  imports: [
    // Infrastructure (shared kernel)
    ContextModule,
    DatabaseModule,
    SharedModule,
    EventEmitterModule.forRoot({ wildcard: false }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 300 }],
      // Only for automated test runs — never set this in a deployed environment.
      skipIf: () => process.env.THROTTLE_DISABLED === 'true' && process.env.NODE_ENV !== 'production',
    }),

    // Foundation
    AuditModule,
    IdentityModule,
    PlatformModule,
    OrganizationModule,

    // People operations
    EmployeesModule,
    LeaveModule,
    AttendanceModule,
    ExpensesModule,
    PayrollModule,

    // Work management
    ProjectsModule,
    TasksModule,
    TicketsModule,

    // Communication
    AnnouncementsModule,
    MeetingsModule,
    NotificationsModule,

    // Orchestration & read models
    OnboardingModule,
    ReportingModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: UserThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: AuthorizationGuard },
    { provide: APP_INTERCEPTOR, useClass: MetricsInterceptor },
  ],
})
export class AppModule {}
