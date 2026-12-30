import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity';
import { OrganizationModule } from '../organization';
import { PlatformModule } from '../platform';
import { EmployeesController } from './api/employees.controller';
import { EmployeeDocumentsService } from './application/employee-documents.service';
import { EmployeeLifecycleService } from './application/employee-lifecycle.service';
import { EmployeeImportService } from './application/employee-import.service';
import { EmployeesFacade } from './application/employees.facade';
import { LoginPolicyService } from './application/login-policy.service';
import { EmployeesService } from './application/employees.service';

@Module({
  imports: [IdentityModule, OrganizationModule, PlatformModule],
  controllers: [EmployeesController],
  providers: [EmployeesService, EmployeeLifecycleService, EmployeeDocumentsService, LoginPolicyService, EmployeeImportService, EmployeesFacade],
  exports: [EmployeesFacade, EmployeesService],
})
export class EmployeesModule {}
