import { Body, Controller, Get, Header, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags, PartialType } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsISO8601, IsOptional, IsString, IsUrl, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { P, PlanFeature, RequireAny } from '../../../shared';
import { MeetingsService } from '../application/meetings.service';

class MeetingDto {
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(160) title: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(4000) agenda?: string;
  @ApiProperty({ example: '2026-12-10T10:00:00+05:30' }) @IsISO8601({ strict: true }) startAt: string;
  @ApiProperty({ example: '2026-12-10T11:00:00+05:30' }) @IsISO8601({ strict: true }) endAt: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) location?: string;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => !!v) @IsUrl({ require_protocol: true }) meetingUrl?: string;
  @ApiProperty({ type: [String] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @IsString({ each: true }) participantIds: string[];
}
class UpdateMeetingDto extends PartialType(MeetingDto) {}
class RespondDto {
  @ApiProperty({ enum: ['ACCEPTED', 'DECLINED'] }) @IsIn(['ACCEPTED', 'DECLINED']) response: 'ACCEPTED' | 'DECLINED';
}
class MeetingQuery {
  @IsOptional() @IsIn(['upcoming', 'past', 'all']) range?: 'upcoming' | 'past' | 'all';
  @IsOptional() @IsIn(['mine', 'all']) scope?: 'mine' | 'all';
}

@ApiTags('Meetings')
@ApiBearerAuth()
@PlanFeature('meetings')
@RequireAny(P.MeetingsSelf)
@Controller('meetings')
export class MeetingsController {
  constructor(private readonly meetings: MeetingsService) {}

  @Get()
  list(@Query() q: MeetingQuery) {
    return this.meetings.list(q.range, q.scope);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.meetings.get(id);
  }

  @Get(':id/ics')
  @Header('Content-Type', 'text/calendar; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="meeting.ics"')
  ics(@Param('id') id: string) {
    return this.meetings.ics(id);
  }

  @Post()
  create(@Body() dto: MeetingDto) {
    return this.meetings.create(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateMeetingDto) {
    return this.meetings.update(id, dto);
  }

  @Post(':id/cancel')
  cancel(@Param('id') id: string) {
    return this.meetings.cancel(id);
  }

  @Post(':id/respond')
  respond(@Param('id') id: string, @Body() dto: RespondDto) {
    return this.meetings.respond(id, dto.response);
  }
}
