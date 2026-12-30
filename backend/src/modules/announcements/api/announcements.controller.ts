import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsISO8601, IsOptional, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { P, PlanFeature, RequireAny } from '../../../shared';
import { AnnouncementsService } from '../application/announcements.service';

class AnnouncementDto {
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(160) title: string;
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(5000) body: string;
  @ApiPropertyOptional({ description: 'null for company-wide' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(40) departmentId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() pinned?: boolean;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsISO8601({ strict: true }) expiresAt?: string | null;
}
class UpdateAnnouncementDto extends PartialType(AnnouncementDto) {}

@ApiTags('Announcements')
@ApiBearerAuth()
@PlanFeature('announcements')
@Controller('announcements')
export class AnnouncementsController {
  constructor(private readonly announcements: AnnouncementsService) {}

  @Get()
  @RequireAny(P.AnnouncementsView)
  list(@Query('includeExpired') includeExpired?: string) {
    return this.announcements.list(includeExpired === 'true');
  }

  @Post()
  @RequireAny(P.AnnouncementsPublish)
  create(@Body() dto: AnnouncementDto) {
    return this.announcements.create(dto);
  }

  @Patch(':id')
  @RequireAny(P.AnnouncementsPublish)
  update(@Param('id') id: string, @Body() dto: UpdateAnnouncementDto) {
    return this.announcements.update(id, dto);
  }

  @Delete(':id')
  @RequireAny(P.AnnouncementsPublish)
  @HttpCode(204)
  remove(@Param('id') id: string) {
    return this.announcements.remove(id);
  }

  @Post(':id/read')
  @RequireAny(P.AnnouncementsView)
  @HttpCode(204)
  read(@Param('id') id: string) {
    return this.announcements.markRead(id);
  }
}
