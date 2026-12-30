import { BadRequestException, Body, Controller, ForbiddenException, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { nextPeriod, P, periodFromKey, PlanFeature, previousPeriod, RequestContext, RequireAny } from '../../../shared';
import { EmployeesFacade } from '../../employees';
import { LeaveBalanceService } from '../application/leave-balance.service';
import { LeaveTypesService } from '../application/leave-types.service';
import { LeaveService } from '../application/leave.service';
import { AdjustBalanceDto, ApplyLeaveDto, ApproveDto, LeaveQuery, LeaveTypeDto, OnLeaveQuery, PeriodQuery, RejectDto, SetAllocationsDto, UpdateLeaveTypeDto, YearQuery } from './leave.dto';

@ApiTags('Leave')
@ApiBearerAuth()
@PlanFeature('leave')
@Controller('leave')
export class LeaveController {
  constructor(
    private readonly leave: LeaveService,
    private readonly types: LeaveTypesService,
    private readonly balances: LeaveBalanceService,
    private readonly employees: EmployeesFacade,
    private readonly ctx: RequestContext,
  ) {}

  // Types
  @Get('types')
  @RequireAny(P.LeaveSelf, P.OrgManage)
  listTypes(@Query('all') all?: string) {
    return this.types.list(all === 'true' && this.ctx.can(P.OrgManage));
  }

  @Post('types')
  @RequireAny(P.OrgManage)
  createType(@Body() dto: LeaveTypeDto) {
    return this.types.create(dto);
  }

  @Patch('types/:id')
  @RequireAny(P.OrgManage)
  updateType(@Param('id') id: string, @Body() dto: UpdateLeaveTypeDto) {
    return this.types.update(id, dto);
  }

  // Periods — leave is allocated per half of the financial year
  @Get('periods')
  @RequireAny(P.LeaveSelf, P.LeaveManageBalances)
  async periods() {
    const current = await this.balances.periodAt(this.ctx.companyId);
    const keys = [previousPeriod(previousPeriod(current.key)), previousPeriod(current.key), current.key, nextPeriod(current.key)];
    return { current: current.key, periods: keys.map((k) => { const p = periodFromKey(k); return { key: k, label: p.label, start: p.start, end: p.end }; }) };
  }

  // Balances
  @Get('balances/me')
  @RequireAny(P.LeaveSelf)
  async myBalances(@Query() q: PeriodQuery) {
    return this.balances.summary(this.ctx.companyId, this.ctx.employeeId, q.period ?? (await this.balances.periodAt(this.ctx.companyId)).key);
  }

  @Get('balances/:employeeId')
  @RequireAny(P.LeaveViewAll, P.LeaveApproveTeam)
  async employeeBalances(@Param('employeeId') employeeId: string, @Query() q: PeriodQuery) {
    if (!this.ctx.can(P.LeaveViewAll)) {
      const team = await this.employees.reportIds(this.ctx.companyId, this.ctx.employeeId);
      if (!team.includes(employeeId)) throw new ForbiddenException('This employee is not in your team');
    }
    await this.employees.get(this.ctx.companyId, employeeId);
    return this.balances.summary(this.ctx.companyId, employeeId, q.period ?? (await this.balances.periodAt(this.ctx.companyId)).key);
  }

  /** Days each leave type gives in a half-year period. */
  @Get('allocations')
  @RequireAny(P.LeaveManageBalances, P.LeaveViewAll)
  async allocations(@Query() q: PeriodQuery) {
    return this.balances.allocations(this.ctx.companyId, q.period ?? (await this.balances.periodAt(this.ctx.companyId)).key);
  }

  /** HR sets the leaves for a 6-month period. */
  @Put('allocations')
  @RequireAny(P.LeaveManageBalances)
  async setAllocations(@Body() dto: SetAllocationsDto) {
    for (const i of dto.items) if (Math.round(i.days * 2) !== i.days * 2) throw new BadRequestException('Use whole or half days');
    await this.balances.setAllocations(this.ctx.companyId, dto.period, dto.items);
    return this.balances.allocations(this.ctx.companyId, dto.period);
  }

  /** Leaves taken and pending for everyone (employees and management) in a period. */
  @Get('report')
  @RequireAny(P.LeaveViewAll)
  async report(@Query() q: PeriodQuery) {
    return this.balances.report(this.ctx.companyId, q.period ?? (await this.balances.periodAt(this.ctx.companyId)).key);
  }

  @Post('balances/adjust')
  @RequireAny(P.LeaveManageBalances)
  adjust(@Body() dto: AdjustBalanceDto) {
    if (Math.round(dto.days * 2) !== dto.days * 2) throw new BadRequestException('Adjust in multiples of half a day');
    return this.types.adjust(dto);
  }

  // Requests
  @Post('requests')
  @RequireAny(P.LeaveSelf)
  apply(@Body() dto: ApplyLeaveDto) {
    return this.leave.apply(dto);
  }

  @Get('requests/me')
  @RequireAny(P.LeaveSelf)
  mine(@Query() q: YearQuery) {
    return this.leave.myRequests(q.year);
  }

  @Get('requests')
  @RequireAny(P.LeaveViewAll, P.LeaveApproveTeam)
  list(@Query() q: LeaveQuery) {
    return this.leave.list(q);
  }

  @Get('approvals')
  @RequireAny(P.LeaveApproveTeam, P.LeaveApproveHr)
  approvals() {
    return this.leave.approvalQueue();
  }

  @Get('on-leave')
  @RequireAny(P.LeaveSelf)
  onLeave(@Query() q: OnLeaveQuery) {
    return this.leave.onLeave(q.date);
  }

  @Get('requests/:id')
  @RequireAny(P.LeaveSelf)
  get(@Param('id') id: string) {
    return this.leave.get(id);
  }

  @Post('requests/:id/approve')
  @RequireAny(P.LeaveApproveTeam, P.LeaveApproveHr)
  approve(@Param('id') id: string, @Body() dto: ApproveDto) {
    return this.leave.approve(id, dto.note);
  }

  @Post('requests/:id/reject')
  @RequireAny(P.LeaveApproveTeam, P.LeaveApproveHr)
  reject(@Param('id') id: string, @Body() dto: RejectDto) {
    return this.leave.reject(id, dto.note);
  }

  @Post('requests/:id/cancel')
  @RequireAny(P.LeaveSelf)
  cancel(@Param('id') id: string) {
    return this.leave.cancel(id);
  }
}
