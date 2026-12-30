import {
  Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post, Query, Res, StreamableFile, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { MAX_UPLOAD_BYTES, P, RequestContext, RequireAny } from '../../../shared';
import { EmployeeDocumentsService } from '../application/employee-documents.service';
import { EmployeeLifecycleService } from '../application/employee-lifecycle.service';
import { EmployeeImportService, IMPORT_TEMPLATE } from '../application/employee-import.service';
import { EmployeesFacade } from '../application/employees.facade';
import { EmployeesService } from '../application/employees.service';
import {
  AnnouncementAccessDto, CreateEmployeeDto, EmployeeQuery, ExitEmployeeDto, SetEmployeeStatusDto, UpdateEmployeeDto, UpdateSelfDto, UploadDocumentDto,
} from './employees.dto';

@ApiTags('Employees')
@ApiBearerAuth()
@Controller('employees')
export class EmployeesController {
  constructor(
    private readonly employees: EmployeesService,
    private readonly lifecycle: EmployeeLifecycleService,
    private readonly files: EmployeeDocumentsService,
    private readonly importer: EmployeeImportService,
    private readonly facade: EmployeesFacade,
    private readonly ctx: RequestContext,
  ) {}

  /** Full list for HR/management; a reduced directory for everyone else (used by pickers). */
  @Get()
  @RequireAny(P.EmployeesView, P.EmployeesDirectory)
  list(@Query() q: EmployeeQuery) {
    return this.employees.list(q);
  }

  @Get('export')
  @RequireAny(P.EmployeesView)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="employees.csv"')
  export() {
    return this.employees.exportCsv();
  }

  @Get('import/template')
  @RequireAny(P.EmployeesManage)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="employee-import-template.csv"')
  importTemplate() {
    return IMPORT_TEMPLATE;
  }

  @Post('import')
  @RequireAny(P.EmployeesManage)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 2 * 1024 * 1024 } }))
  import(@UploadedFile() file: Express.Multer.File) {
    return this.importer.import(file?.buffer ?? Buffer.alloc(0));
  }

  @Get('me')
  me() {
    return this.employees.get(this.ctx.employeeId);
  }

  @Patch('me')
  updateMe(@Body() dto: UpdateSelfDto) {
    return this.employees.updateSelf(dto);
  }

  /** Everyone reporting (directly or indirectly) to the caller, plus the people on projects they lead or manage. */
  @Get('team')
  @RequireAny(P.TeamView)
  async team() {
    const me = this.ctx.employeeId;
    const [reports, projectTeam] = await Promise.all([
      this.facade.reportIds(this.ctx.companyId, me),
      this.employees.projectTeamIds(me),
    ]);
    return this.employees.byIds([...new Set([...reports, ...projectTeam])].filter((id) => id !== me));
  }

  @Post()
  @RequireAny(P.EmployeesManage, P.LoginsCreate)
  create(@Body() dto: CreateEmployeeDto) {
    return this.employees.createAsActor(dto as never);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.employees.get(id);
  }

  /** HR edits profiles; the CEO and COO may change the role and login email of the logins they create. */
  @Patch(':id')
  @RequireAny(P.EmployeesManage, P.LoginsCreate)
  update(@Param('id') id: string, @Body() dto: UpdateEmployeeDto) {
    return this.employees.update(id, dto);
  }

  @Post(':id/status')
  @RequireAny(P.EmployeesManage, P.LoginsCreate)
  @HttpCode(204)
  setStatus(@Param('id') id: string, @Body() dto: SetEmployeeStatusDto) {
    return this.lifecycle.setStatus(id, dto.status);
  }

  @Post(':id/exit/cancel')
  @RequireAny(P.EmployeesManage, P.LoginsCreate)
  @HttpCode(204)
  cancelExit(@Param('id') id: string) {
    return this.lifecycle.cancelExit(id);
  }

  @Post(':id/exit')
  @RequireAny(P.EmployeesManage, P.LoginsCreate)
  @HttpCode(204)
  exit(@Param('id') id: string, @Body() dto: ExitEmployeeDto) {
    return this.lifecycle.exit(id, dto.exitedOn, dto.reason);
  }

  @Post(':id/reset-password')
  @RequireAny(P.EmployeesManage, P.LoginsCreate)
  resetPassword(@Param('id') id: string) {
    return this.lifecycle.resetPassword(id);
  }

  @Post(':id/announcement-access')
  @RequireAny(P.EmployeesManage)
  announcementAccess(@Param('id') id: string, @Body() dto: AnnouncementAccessDto) {
    return this.lifecycle.setAnnouncementAccess(id, dto.enabled);
  }

  @Get(':id/documents')
  documents(@Param('id') id: string) {
    return this.files.list(id);
  }

  @Post(':id/documents')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES } }))
  upload(@Param('id') id: string, @Body() dto: UploadDocumentDto, @UploadedFile() file: Express.Multer.File) {
    return this.files.upload(id, dto.type, file);
  }

  @Get(':id/documents/:docId/download')
  async download(@Param('id') id: string, @Param('docId') docId: string, @Res({ passthrough: true }) res: Response) {
    const { doc, stream } = await this.files.download(id, docId);
    res.set({ 'Content-Type': doc.mimeType, 'Content-Disposition': `attachment; filename="${encodeURIComponent(doc.fileName)}"` });
    return new StreamableFile(stream);
  }

  @Delete(':id/documents/:docId')
  @HttpCode(204)
  deleteDocument(@Param('id') id: string, @Param('docId') docId: string) {
    return this.files.remove(id, docId);
  }
}
