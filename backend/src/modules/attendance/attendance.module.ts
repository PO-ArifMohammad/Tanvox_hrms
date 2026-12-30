import { Module } from '@nestjs/common';
import { EmployeesModule } from '../employees';
import { LeaveModule } from '../leave';
import { OrganizationModule } from '../organization';
import { AttendanceController } from './api/attendance.controller';
import { AttendanceFacade } from './application/attendance.facade';
import { AttendanceListeners } from './application/attendance.listeners';
import { AttendancePolicyService } from './application/attendance-policy.service';
import { AttendanceReportsService } from './application/attendance-reports.service';
import { PunchesService } from './application/punches.service';
import { RegularizationsService } from './application/regularizations.service';

@Module({
  imports: [EmployeesModule, LeaveModule, OrganizationModule],
  controllers: [AttendanceController],
  providers: [AttendancePolicyService, PunchesService, AttendanceReportsService, RegularizationsService, AttendanceFacade, AttendanceListeners],
  exports: [AttendanceFacade],
})
export class AttendanceModule {}
