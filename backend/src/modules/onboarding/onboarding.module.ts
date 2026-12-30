import { Module } from '@nestjs/common';
import { EmployeesModule } from '../employees';
import { IdentityModule } from '../identity';
import { LeaveModule } from '../leave';
import { OrganizationModule } from '../organization';
import { PayrollModule } from '../payroll';
import { PlatformModule } from '../platform';
import { OnboardingController } from './api/onboarding.controller';
import { OnboardingService } from './application/onboarding.service';

@Module({
  imports: [IdentityModule, PlatformModule, OrganizationModule, LeaveModule, PayrollModule, EmployeesModule],
  controllers: [OnboardingController],
  providers: [OnboardingService],
})
export class OnboardingModule {}
