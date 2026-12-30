import { Module } from '@nestjs/common';
import { EmployeesModule } from '../employees';
import { OrganizationModule } from '../organization';
import { PlatformModule } from '../platform';
import { ProjectsModule } from '../projects';
import { TasksController } from './api/tasks.controller';
import { TasksService } from './application/tasks.service';

@Module({
  imports: [EmployeesModule, OrganizationModule, PlatformModule, ProjectsModule],
  controllers: [TasksController],
  providers: [TasksService],
})
export class TasksModule {}
