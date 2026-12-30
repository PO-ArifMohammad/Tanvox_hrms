import { Module } from '@nestjs/common';
import { CompaniesController } from './api/companies.controller';
import { PlansController } from './api/plans.controller';
import { CompaniesService } from './application/companies.service';
import { PlansService } from './application/plans.service';
import { PlatformFacade } from './application/platform.facade';

@Module({
  controllers: [CompaniesController, PlansController],
  providers: [CompaniesService, PlansService, PlatformFacade],
  exports: [PlatformFacade],
})
export class PlatformModule {}
