import { Module } from '@nestjs/common';
import { PlatformModule } from '../platform';
import { OrganizationController } from './api/organization.controller';
import { OrganizationFacade } from './application/organization.facade';
import { OrganizationService } from './application/organization.service';

@Module({
  imports: [PlatformModule],
  controllers: [OrganizationController],
  providers: [OrganizationService, OrganizationFacade],
  exports: [OrganizationFacade],
})
export class OrganizationModule {}
