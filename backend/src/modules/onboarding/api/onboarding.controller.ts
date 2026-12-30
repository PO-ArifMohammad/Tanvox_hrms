import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEmail, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { P, RequireAny } from '../../../shared';
import { INDIAN_STATES } from '../../platform';
import { OnboardingService } from '../application/onboarding.service';

class CompanyDetailsDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) name: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) legalName?: string;
  @ApiProperty() @IsEmail() email: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) address?: string;
  @ApiProperty({ enum: INDIAN_STATES }) @IsIn(INDIAN_STATES) state: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\d{2}[A-Z]{5}\d{4}[A-Z]\dZ[A-Z\d]$/, { message: 'GSTIN format is invalid' }) gstin?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^[A-Z]{5}\d{4}[A-Z]$/, { message: 'PAN format is invalid' }) pan?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^[A-Z]{4}\d{5}[A-Z]$/, { message: 'TAN format is invalid' }) tan?: string;
}

class AdminDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(60) firstName: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(60) lastName: string;
  @ApiProperty() @IsEmail() email: string;
  @ApiProperty() @Matches(/^\+?[\d\s-]{8,20}$/, { message: 'Enter a valid mobile number' }) mobile: string;
}

class RegisterCompanyDto {
  @ApiProperty({ type: CompanyDetailsDto }) @ValidateNested() @Type(() => CompanyDetailsDto) company: CompanyDetailsDto;
  @ApiProperty() @IsString() @MaxLength(40) planId: string;
  @ApiProperty({ enum: ['TRIAL', 'ACTIVE'] }) @IsIn(['TRIAL', 'ACTIVE']) activation: 'TRIAL' | 'ACTIVE';
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(90) trialDays?: number;
  @ApiProperty({ type: AdminDto }) @ValidateNested() @Type(() => AdminDto) admin: AdminDto;
}

@ApiTags('Platform · Companies')
@ApiBearerAuth()
@RequireAny(P.PlatformCompanies)
@Controller('platform/companies')
export class OnboardingController {
  constructor(private readonly onboarding: OnboardingService) {}

  @Post()
  register(@Body() dto: RegisterCompanyDto) {
    return this.onboarding.register(dto);
  }

  /** Leadership logins (CEO, CFO, COO, CTO, CIO, HR Manager) of a company. */
  @Get(':id/leadership')
  leadershipLogins(@Param('id') id: string) {
    return this.onboarding.leadershipLogins(id);
  }

  /** The Super Admin creates CEO logins; the CEO creates the rest of the leadership. */
  @Post(':id/ceo')
  addCeoLogin(@Param('id') id: string, @Body() dto: AdminDto) {
    return this.onboarding.addCeoLogin(id, dto);
  }

  @Post(':id/leadership/:userId/reset-password')
  resetCeoPassword(@Param('id') id: string, @Param('userId') userId: string) {
    return this.onboarding.resetCeoPassword(id, userId);
  }
}
