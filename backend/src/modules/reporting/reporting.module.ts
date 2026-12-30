import { Module } from '@nestjs/common';
import { EmployeesModule } from '../employees';
import { PlatformModule } from '../platform';
import { ReportingController } from './api/reporting.controller';
import { DashboardService } from './application/dashboard.service';
import { PlatformAnalyticsService } from './application/platform-analytics.service';

@Module({
  imports: [PlatformModule, EmployeesModule],
  controllers: [ReportingController],
  providers: [DashboardService, PlatformAnalyticsService],
})
export class ReportingModule {}
