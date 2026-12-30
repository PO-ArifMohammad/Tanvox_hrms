import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { P, PageQuery, PlanFeature, RequireAny } from '../../../shared';
import { TicketsService } from '../application/tickets.service';
import { TICKET_CATEGORIES } from '../events';

const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
const STATUSES = ['OPEN', 'IN_PROGRESS', 'PENDING', 'RESOLVED', 'CLOSED'] as const;

class CreateTicketDto {
  @ApiProperty() @IsString() @MinLength(5) @MaxLength(200) title: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(4000) description?: string;
  @ApiProperty({ enum: TICKET_CATEGORIES }) @IsIn(TICKET_CATEGORIES) category: string;
  @ApiProperty({ enum: PRIORITIES }) @IsIn(PRIORITIES) priority: (typeof PRIORITIES)[number];
  @ApiPropertyOptional() @IsOptional() @IsString() assigneeId?: string;
  @ApiPropertyOptional({ description: 'Employee who tests the fix' }) @IsOptional() @IsString() @MaxLength(40) testerId?: string;
}

class UpdateTicketDto {
  @ApiPropertyOptional({ enum: STATUSES }) @IsOptional() @IsIn(STATUSES) status?: (typeof STATUSES)[number];
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() assigneeId?: string | null;
  @ApiPropertyOptional({ description: 'Employee who tests the fix; null removes' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(40) testerId?: string | null;
  @ApiPropertyOptional({ enum: PRIORITIES }) @IsOptional() @IsIn(PRIORITIES) priority?: (typeof PRIORITIES)[number];
}

class CommentDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(4000) body: string;
}

class TicketQueryDto extends PageQuery {
  @IsOptional() @IsIn(STATUSES) status?: (typeof STATUSES)[number];
  @IsOptional() @IsIn(PRIORITIES) priority?: (typeof PRIORITIES)[number];
  @IsOptional() @IsIn(TICKET_CATEGORIES) category?: string;
  @IsOptional() @IsIn(['mine', 'assigned', 'testing', 'all']) scope?: 'mine' | 'assigned' | 'testing' | 'all';
}

@ApiTags('Tickets')
@ApiBearerAuth()
@PlanFeature('tickets')
@RequireAny(P.TicketsSelf)
@Controller('tickets')
export class TicketsController {
  constructor(private readonly tickets: TicketsService) {}

  @Get('categories')
  categories() {
    return TICKET_CATEGORIES;
  }

  @Get()
  list(@Query() q: TicketQueryDto) {
    return this.tickets.list(q);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.tickets.get(id);
  }

  @Post()
  create(@Body() dto: CreateTicketDto) {
    return this.tickets.create(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateTicketDto) {
    return this.tickets.update(id, dto);
  }

  @Post(':id/comments')
  comment(@Param('id') id: string, @Body() dto: CommentDto) {
    return this.tickets.comment(id, dto.body);
  }
}
