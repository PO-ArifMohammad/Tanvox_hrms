import { Body, Controller, Get, Header, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { P, PlanFeature, RequireAny } from '../../../shared';
import { AttendanceReportsService } from '../application/attendance-reports.service';
import { PunchesService } from '../application/punches.service';
import { RegularizationsService } from '../application/regularizations.service';
import { DailyQuery, MonthQuery, ReportQuery, RegularizationDto, ReviewDto } from './attendance.dto';

@ApiTags('Attendance')
@ApiBearerAuth()
@PlanFeature('attendance')
@Controller('attendance')
export class AttendanceController {
  constructor(
    private readonly punches: PunchesService,
    private readonly reports: AttendanceReportsService,
    private readonly corrections: RegularizationsService,
  ) {}

  @Get('today')
  @RequireAny(P.AttendanceSelf)
  today() {
    return this.punches.today();
  }

  @Post('check-in')
  @RequireAny(P.AttendanceSelf)
  @HttpCode(200)
  checkIn() {
    return this.punches.checkIn();
  }

  @Post('break/start')
  @RequireAny(P.AttendanceSelf)
  @HttpCode(200)
  startBreak() {
    return this.punches.startBreak();
  }

  @Post('break/end')
  @RequireAny(P.AttendanceSelf)
  @HttpCode(200)
  endBreak() {
    return this.punches.endBreak();
  }

  @Post('check-out')
  @RequireAny(P.AttendanceSelf)
  @HttpCode(200)
  checkOut() {
    return this.punches.checkOut();
  }

  @Get('me')
  @RequireAny(P.AttendanceSelf)
  myMonth(@Query() q: MonthQuery) {
    return this.reports.myMonth(q.year, q.month);
  }

  @Get('employees/:employeeId')
  @RequireAny(P.AttendanceTeam, P.AttendanceAll)
  employeeMonth(@Param('employeeId') employeeId: string, @Query() q: MonthQuery) {
    return this.reports.employeeMonth(employeeId, q.year, q.month);
  }

  @Get('daily')
  @RequireAny(P.AttendanceTeam, P.AttendanceAll)
  daily(@Query() q: DailyQuery) {
    return this.reports.daily(q.date, q.departmentId);
  }

  @Get('report')
  @RequireAny(P.AttendanceTeam, P.AttendanceAll)
  report(@Query() q: ReportQuery) {
    return this.reports.monthlyReport(q.year, q.month, q.group);
  }

  @Get('report/export')
  @RequireAny(P.AttendanceTeam, P.AttendanceAll)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="attendance-register.csv"')
  reportCsv(@Query() q: ReportQuery) {
    return this.reports.monthlyReportCsv(q.year, q.month, q.group);
  }

  @Get('report/export-detailed')
  @RequireAny(P.AttendanceTeam, P.AttendanceAll)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="attendance-check-in-out.csv"')
  reportDetailCsv(@Query() q: ReportQuery) {
    return this.reports.monthlyDetailCsv(q.year, q.month, q.group);
  }

  @Post('regularizations')
  @RequireAny(P.AttendanceSelf)
  regularize(@Body() dto: RegularizationDto) {
    return this.corrections.request(dto);
  }

  @Get('regularizations/me')
  @RequireAny(P.AttendanceSelf)
  myRegularizations() {
    return this.corrections.mine();
  }

  @Get('regularizations')
  @RequireAny(P.AttendanceTeam, P.AttendanceManage)
  queue() {
    return this.corrections.queue();
  }

  @Post('regularizations/:id/review')
  @RequireAny(P.AttendanceTeam, P.AttendanceManage)
  @HttpCode(204)
  review(@Param('id') id: string, @Body() dto: ReviewDto) {
    return this.corrections.review(id, dto.approve, dto.note);
  }
}
