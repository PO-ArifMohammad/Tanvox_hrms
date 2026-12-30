import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { EmployeeEvents, type EmployeeCreatedEvent, type EmployeeExitedEvent } from '../../employees';
import { PrismaService } from '../../../shared';
import { LeaveBalanceService } from './leave-balance.service';

@Injectable()
export class LeaveListeners {
  private readonly logger = new Logger(LeaveListeners.name);

  constructor(private readonly balances: LeaveBalanceService, private readonly prisma: PrismaService) {}

  /** Give new joiners their (pro-rated) balances straight away. */
  @OnEvent(EmployeeEvents.Created)
  async onEmployeeCreated(e: EmployeeCreatedEvent) {
    try {
      await this.balances.ensure(e.companyId, e.employeeId, (await this.balances.periodAt(e.companyId, e.joinedOn)).key);
    } catch (err) {
      // Balances are also created lazily on first read, so this is recoverable.
      this.logger.warn(`Could not initialise leave balances for ${e.employeeId}: ${(err as Error).message}`);
    }
  }

  /** Pending requests of a leaver are withdrawn and their held days released. */
  @OnEvent(EmployeeEvents.Exited)
  async onEmployeeExited(e: EmployeeExitedEvent) {
    const pending = await this.prisma.unscoped.leaveRequest.findMany({ where: { companyId: e.companyId, employeeId: e.employeeId, status: 'PENDING' } });
    for (const r of pending) {
      const period = (await this.balances.periodAt(r.companyId, r.fromDate)).key;
      await this.prisma.unscoped.$transaction(async (tx) => {
        const { count } = await tx.leaveRequest.updateMany({ where: { id: r.id, status: 'PENDING' }, data: { status: 'CANCELLED', stage: 'CLOSED', hrNote: 'Withdrawn on exit' } });
        if (!count) return;
        await tx.leaveBalance.update({
          where: { employeeId_leaveTypeId_period: { employeeId: r.employeeId, leaveTypeId: r.leaveTypeId, period } },
          data: { pending: { decrement: r.days } },
        });
      });
    }
  }
}
