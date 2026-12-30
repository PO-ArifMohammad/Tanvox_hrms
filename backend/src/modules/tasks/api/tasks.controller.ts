import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { P, PlanFeature, RequireAny } from '../../../shared';
import { TasksService } from '../application/tasks.service';

const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
const STATUSES = ['TODO', 'IN_PROGRESS', 'DELAYED', 'COMPLETED'] as const;

class TaskDto {
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(200) title: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(4000) description?: string;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(40) projectId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) assigneeId?: string;
  @ApiProperty() @Matches(/^\d{4}-\d{2}-\d{2}$/) dueDate: string;
  @ApiPropertyOptional({ enum: PRIORITIES }) @IsOptional() @IsIn(PRIORITIES) priority?: (typeof PRIORITIES)[number];
  @ApiPropertyOptional({ description: 'Self task visible only to you' }) @IsOptional() @IsBoolean() isPrivate?: boolean;
}

class UpdateTaskDto extends PartialType(TaskDto) {
  @ApiPropertyOptional({ enum: STATUSES }) @IsOptional() @IsIn(STATUSES) status?: (typeof STATUSES)[number];
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(100) progress?: number;
}

class CommentDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(2000) body: string;
}

class TaskQueryDto {
  @IsOptional() @IsIn(['mine', 'team', 'all']) scope?: 'mine' | 'team' | 'all';
  @IsOptional() @IsString() @MaxLength(40) projectId?: string;
  @IsOptional() @IsString() @MaxLength(40) assigneeId?: string;
  @IsOptional() @IsIn(STATUSES) status?: (typeof STATUSES)[number];
}

@ApiTags('Tasks')
@ApiBearerAuth()
@PlanFeature('tasks')
@RequireAny(P.TasksSelf)
@Controller('tasks')
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  /** Another project's tasks need its security PIN in the X-Project-Pin header. */
  @Get()
  list(@Query() q: TaskQueryDto, @Headers('x-project-pin') pin?: string) {
    return this.tasks.list(q, pin);
  }

  @Get(':id')
  get(@Param('id') id: string, @Headers('x-project-pin') pin?: string) {
    return this.tasks.get(id, pin);
  }

  @Post()
  create(@Body() dto: TaskDto) {
    return this.tasks.create(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateTaskDto) {
    return this.tasks.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id') id: string, @Headers('x-project-pin') pin?: string) {
    return this.tasks.remove(id, pin);
  }

  @Post(':id/comments')
  comment(@Param('id') id: string, @Body() dto: CommentDto) {
    return this.tasks.comment(id, dto.body);
  }
}
