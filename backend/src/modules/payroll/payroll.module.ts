import { Module } from '@nestjs/common';
import { AttendanceModule } from '../attendance';
import { EmployeesModule } from '../employees';
import { ExpensesModule } from '../expenses';
import { IdentityModule } from '../identity';
import { LeaveModule } from '../leave';
import { OrganizationModule } from '../organization';
import { PlatformModule } from '../platform';
import { PayrollController } from './api/payroll.controller';
import { CompensationService } from './application/compensation.service';
import { PayrollReportsService } from './application/payroll-reports.service';
import { PayrollRunService } from './application/payroll-run.service';
import { PayslipsService } from './application/payslips.service';

@Module({
  imports: [IdentityModule, EmployeesModule, OrganizationModule, AttendanceModule, LeaveModule, ExpensesModule, PlatformModule],
  controllers: [PayrollController],
  providers: [PayrollRunService, PayslipsService, CompensationService, PayrollReportsService],
  exports: [CompensationService],
})
export class PayrollModule {}
