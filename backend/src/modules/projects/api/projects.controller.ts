import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags, PartialType } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { P, PlanFeature, RequireAny } from '../../../shared';
import { ProjectsService } from '../application/projects.service';

const STATUSES = ['PLANNING', 'ON_TRACK', 'AT_RISK', 'DELAYED', 'ON_HOLD', 'COMPLETED'] as const;
type Status = (typeof STATUSES)[number];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

class ProjectDto {
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(120) name: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @ApiProperty() @IsString() @MaxLength(40) leadId: string;
  @ApiProperty() @Matches(DATE) startDate: string;
  @ApiProperty() @Matches(DATE) deadline: string;
  @ApiPropertyOptional({ enum: STATUSES }) @IsOptional() @IsIn(STATUSES) status?: Status;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(0) @Max(100) progressOverride?: number | null;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) memberIds?: string[];
}
class UpdateProjectDto extends PartialType(ProjectDto) {}
class MemberDto {
  @ApiProperty() @IsString() @MaxLength(40) employeeId: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) role?: string;
}
class PinDto {
  @ApiProperty({ example: '4821' }) @Matches(/^\d{4,8}$/, { message: 'PIN must be 4–8 digits' }) pin: string;
}
class ProjectQuery {
  @IsOptional() @IsIn(STATUSES) status?: Status;
}

@ApiTags('Projects')
@ApiBearerAuth()
@PlanFeature('projects')
@Controller('projects')
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  @RequireAny(P.ProjectsView)
  list(@Query() q: ProjectQuery) {
    return this.projects.list(q.status);
  }

  /** Lightweight list for task forms — available to anyone who can create tasks. */
  @Get('options')
  @RequireAny(P.TasksSelf)
  options() {
    return this.projects.options();
  }

  @Get(':id')
  @RequireAny(P.ProjectsView)
  get(@Param('id') id: string, @Headers('x-project-pin') pin?: string) {
    return this.projects.get(id, pin);
  }

  /** Check a project's security PIN (used before showing another project's tasks). */
  @Post(':id/unlock')
  @RequireAny(P.TasksSelf, P.ProjectsView)
  @HttpCode(204)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  unlock(@Param('id') id: string, @Body() dto: PinDto) {
    return this.projects.unlock(id, dto.pin);
  }

  @Put(':id/pin')
  @RequireAny(P.ProjectsManage, P.TasksManage)
  @HttpCode(204)
  setPin(@Param('id') id: string, @Body() dto: PinDto) {
    return this.projects.setPin(id, dto.pin);
  }

  @Post()
  @RequireAny(P.ProjectsManage)
  create(@Body() dto: ProjectDto) {
    return this.projects.create(dto);
  }

  @Patch(':id')
  @RequireAny(P.ProjectsManage)
  update(@Param('id') id: string, @Body() dto: UpdateProjectDto) {
    return this.projects.update(id, dto);
  }

  @Post(':id/members')
  @RequireAny(P.ProjectsManage)
  addMember(@Param('id') id: string, @Body() dto: MemberDto) {
    return this.projects.addMember(id, dto.employeeId, dto.role);
  }

  @Delete(':id/members/:employeeId')
  @RequireAny(P.ProjectsManage)
  @HttpCode(204)
  removeMember(@Param('id') id: string, @Param('employeeId') employeeId: string) {
    return this.projects.removeMember(id, employeeId);
  }
}
