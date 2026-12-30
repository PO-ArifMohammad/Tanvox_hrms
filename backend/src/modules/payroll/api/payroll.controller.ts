import { Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post, Put, Query, Res, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { P, PlanFeature, RequireAny } from '../../../shared';
import { CompensationService } from '../application/compensation.service';
import { PayrollReportsService } from '../application/payroll-reports.service';
import { PayrollRunService } from '../application/payroll-run.service';
import { PayslipsService } from '../application/payslips.service';
import { CreateRunDto, FyQuery, PayrollConfigDto, SalaryStructureDto, TaxSettingsDto } from './payroll.dto';

@ApiTags('Payroll')
@ApiBearerAuth()
@PlanFeature('payroll')
@Controller('payroll')
export class PayrollController {
  constructor(
    private readonly runs: PayrollRunService,
    private readonly payslips: PayslipsService,
    private readonly compensation: CompensationService,
    private readonly reports: PayrollReportsService,
  ) {}

  // ── Settings ──
  @Get('config')
  @RequireAny(P.PayrollView, P.PayrollSettings)
  config() {
    return this.compensation.config();
  }

  @Patch('config')
  @RequireAny(P.PayrollSettings)
  updateConfig(@Body() dto: PayrollConfigDto) {
    return this.compensation.updateConfig(dto);
  }

  @Get('pt-states')
  @RequireAny(P.PayrollView, P.OrgManage)
  ptStates() {
    return this.compensation.ptStates();
  }

  // ── Salary structures ──
  @Get('salary/:employeeId')
  @RequireAny(P.EmployeesSensitive)
  structures(@Param('employeeId') employeeId: string) {
    return this.compensation.structures(employeeId);
  }

  @Post('salary/:employeeId')
  @RequireAny(P.PayrollProcess, P.PayrollApprove)
  addStructure(@Param('employeeId') employeeId: string, @Body() dto: SalaryStructureDto) {
    return this.compensation.reviseAsActor(employeeId, dto);
  }

  // ── Employee self-service ──
  @Get('payslips/me')
  @RequireAny(P.PayslipSelf)
  myPayslips() {
    return this.payslips.mine();
  }

  @Get('payslips/:id')
  @RequireAny(P.PayslipSelf, P.PayrollView)
  payslip(@Param('id') id: string) {
    return this.payslips.get(id);
  }

  @Get('payslips/:id/pdf')
  @RequireAny(P.PayslipSelf, P.PayrollView)
  async payslipPdf(@Param('id') id: string, @Res({ passthrough: true }) res: Response) {
    const { stream, fileName } = await this.payslips.pdf(id);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${fileName}"` });
    return new StreamableFile(stream);
  }

  @Get('tax/me')
  @RequireAny(P.PayslipSelf)
  myTax(@Query() q: FyQuery) {
    return this.compensation.myTax(q.fiscalYear);
  }

  @Put('tax/me')
  @RequireAny(P.PayslipSelf)
  saveMyTax(@Body() dto: TaxSettingsDto) {
    return this.compensation.saveMyTax(dto);
  }

  // ── Runs ──
  @Get('runs')
  @RequireAny(P.PayrollView)
  listRuns() {
    return this.runs.list();
  }

  @Post('runs')
  @RequireAny(P.PayrollProcess)
  createRun(@Body() dto: CreateRunDto) {
    return this.runs.create(dto.year, dto.month);
  }

  @Get('runs/:id')
  @RequireAny(P.PayrollView)
  getRun(@Param('id') id: string) {
    return this.runs.get(id);
  }

  @Post('runs/:id/process')
  @RequireAny(P.PayrollProcess)
  @HttpCode(200)
  process(@Param('id') id: string) {
    return this.runs.process(id);
  }

  @Post('runs/:id/approve')
  @RequireAny(P.PayrollApprove)
  @HttpCode(200)
  approve(@Param('id') id: string) {
    return this.runs.approve(id);
  }

  @Post('runs/:id/disburse')
  @RequireAny(P.PayrollDisburse)
  @HttpCode(200)
  disburse(@Param('id') id: string) {
    return this.runs.disburse(id);
  }

  @Delete('runs/:id')
  @RequireAny(P.PayrollProcess)
  @HttpCode(204)
  remove(@Param('id') id: string) {
    return this.runs.remove(id);
  }

  @Get('runs/:id/export/register')
  @RequireAny(P.PayrollView)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="payroll-register.csv"')
  register(@Param('id') id: string) {
    return this.payslips.registerCsv(id);
  }

  @Get('runs/:id/export/bank')
  @RequireAny(P.PayrollDisburse, P.PayrollApprove)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="bank-transfer.csv"')
  bank(@Param('id') id: string) {
    return this.payslips.bankCsv(id);
  }

  @Get('runs/:id/export/pf-ecr')
  @RequireAny(P.PayrollProcess)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="pf-ecr.csv"')
  pfEcr(@Param('id') id: string) {
    return this.payslips.pfEcrCsv(id);
  }

  // ── Reports ──
  @Get('reports/summary')
  @RequireAny(P.PayrollReports)
  summary() {
    return this.reports.summary();
  }
}
