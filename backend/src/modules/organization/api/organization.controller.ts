import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { P, RequireAny } from '../../../shared';
import { OrganizationService } from '../application/organization.service';
import { CompanySettingsDto, DepartmentDto, DesignationDto, HolidayDto, UpdateDepartmentDto, UpdateDesignationDto } from './organization.dto';

class HolidayQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(2000) @Max(2100) year?: number;
}

@ApiTags('Organization')
@ApiBearerAuth()
@Controller('organization')
export class OrganizationController {
  constructor(private readonly org: OrganizationService) {}

  @Get('company')
  @RequireAny(P.OrgView)
  company() {
    return this.org.company();
  }

  @Patch('company')
  @RequireAny(P.OrgManage)
  updateCompany(@Body() dto: CompanySettingsDto) {
    return this.org.updateCompany({ ...dto });
  }

  @Get('departments')
  @RequireAny(P.OrgView)
  departments() {
    return this.org.departments();
  }

  @Post('departments')
  @RequireAny(P.OrgManage)
  createDepartment(@Body() dto: DepartmentDto) {
    return this.org.createDepartment(dto);
  }

  @Patch('departments/:id')
  @RequireAny(P.OrgManage)
  updateDepartment(@Param('id') id: string, @Body() dto: UpdateDepartmentDto) {
    return this.org.updateDepartment(id, dto);
  }

  @Get('designations')
  @RequireAny(P.OrgView)
  designations() {
    return this.org.designations();
  }

  @Post('designations')
  @RequireAny(P.OrgManage)
  createDesignation(@Body() dto: DesignationDto) {
    return this.org.createDesignation(dto.name);
  }

  @Patch('designations/:id')
  @RequireAny(P.OrgManage)
  updateDesignation(@Param('id') id: string, @Body() dto: UpdateDesignationDto) {
    return this.org.updateDesignation(id, dto);
  }

  @Get('holidays')
  @RequireAny(P.OrgView)
  holidays(@Query() q: HolidayQuery) {
    return this.org.holidays(q.year ?? new Date().getUTCFullYear());
  }

  @Post('holidays')
  @RequireAny(P.OrgManage)
  createHoliday(@Body() dto: HolidayDto) {
    return this.org.createHoliday(dto);
  }

  @Delete('holidays/:id')
  @RequireAny(P.OrgManage)
  @HttpCode(204)
  deleteHoliday(@Param('id') id: string) {
    return this.org.deleteHoliday(id);
  }
}
