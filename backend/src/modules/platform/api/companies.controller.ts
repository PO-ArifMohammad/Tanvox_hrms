import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { P, RequireAny } from '../../../shared';
import { CompaniesService } from '../application/companies.service';
import { ChangePlanDto, CompanyQuery, SetStatusDto, UpdateCompanyDto } from './platform.dto';

@ApiTags('Platform · Companies')
@ApiBearerAuth()
@RequireAny(P.PlatformCompanies)
@Controller('platform/companies')
export class CompaniesController {
  constructor(private readonly companies: CompaniesService) {}

  @Get()
  list(@Query() q: CompanyQuery) {
    return this.companies.list(q);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.companies.get(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateCompanyDto) {
    return this.companies.update(id, dto);
  }

  @Post(':id/status')
  setStatus(@Param('id') id: string, @Body() dto: SetStatusDto) {
    return this.companies.setStatus(id, dto.status, dto.reason);
  }

  @Post(':id/plan')
  changePlan(@Param('id') id: string, @Body() dto: ChangePlanDto) {
    return this.companies.changePlan(id, dto.planId, dto.note);
  }
}
