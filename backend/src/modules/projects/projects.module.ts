import { Module } from '@nestjs/common';
import { EmployeesModule } from '../employees';
import { OrganizationModule } from '../organization';
import { ProjectsController } from './api/projects.controller';
import { ProjectAccessService } from './application/project-access.service';
import { ProjectsService } from './application/projects.service';

@Module({
  imports: [EmployeesModule, OrganizationModule],
  controllers: [ProjectsController],
  providers: [ProjectsService, ProjectAccessService],
  exports: [ProjectAccessService],
})
export class ProjectsModule {}
