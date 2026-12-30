import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { P, PLAN_MODULES, RequireAny } from '../../../shared';
import { PlansService } from '../application/plans.service';
import { CreatePlanDto, UpdatePlanDto } from './platform.dto';

@ApiTags('Platform · Plans')
@ApiBearerAuth()
@RequireAny(P.PlatformPlans)
@Controller('platform/plans')
export class PlansController {
  constructor(private readonly plans: PlansService) {}

  @Get()
  list() {
    return this.plans.list();
  }

  @Get('modules')
  modules() {
    return PLAN_MODULES;
  }

  @Post()
  create(@Body() dto: CreatePlanDto) {
    return this.plans.create(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdatePlanDto) {
    return this.plans.update(id, dto);
  }
}
