import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { P, Public, RequireAny } from '../../../shared';
import { DashboardService } from '../application/dashboard.service';
import { PlatformAnalyticsService } from '../application/platform-analytics.service';

@ApiTags('Reporting')
@ApiBearerAuth()
@Controller()
export class ReportingController {
  constructor(private readonly dashboard: DashboardService, private readonly analytics: PlatformAnalyticsService) {}

  @Get('dashboard')
  get() {
    return this.dashboard.dashboard();
  }

  @Get('platform/analytics')
  @RequireAny(P.PlatformAnalytics)
  platform() {
    return this.analytics.overview();
  }

  /** Liveness probe for load balancers / uptime monitors. */
  @Public()
  @Get('health')
  health() {
    return { status: 'ok', time: new Date().toISOString() };
  }
}
