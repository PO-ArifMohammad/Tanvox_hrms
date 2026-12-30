import { Module } from '@nestjs/common';
import { EmployeesModule } from '../employees';
import { OrganizationModule } from '../organization';
import { LeaveController } from './api/leave.controller';
import { LeaveBalanceService } from './application/leave-balance.service';
import { LeaveTypesService } from './application/leave-types.service';
import { LeaveFacade } from './application/leave.facade';
import { LeaveListeners } from './application/leave.listeners';
import { LeaveService } from './application/leave.service';

@Module({
  imports: [EmployeesModule, OrganizationModule],
  controllers: [LeaveController],
  providers: [LeaveService, LeaveTypesService, LeaveBalanceService, LeaveFacade, LeaveListeners],
  exports: [LeaveFacade],
})
export class LeaveModule {}
