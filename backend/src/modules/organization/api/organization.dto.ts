import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsISO8601, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { UpdateCompanyDto } from '../../platform';

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export class CompanySettingsDto extends UpdateCompanyDto {
  @ApiPropertyOptional({ example: '09:30' }) @IsOptional() @Matches(HHMM, { message: 'Use HH:mm' }) workStart?: string;
  @ApiPropertyOptional({ example: '18:30' }) @IsOptional() @Matches(HHMM, { message: 'Use HH:mm' }) workEnd?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(240) lateGraceMinutes?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(60) @Max(720) halfDayMinutes?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(120) @Max(900) fullDayMinutes?: number;
  @ApiPropertyOptional({ type: [Number] }) @IsOptional() @IsArray() @ArrayMaxSize(6) @IsInt({ each: true }) @Min(0, { each: true }) @Max(6, { each: true }) weeklyOffs?: number[];
  /** First month of the financial year (4 = April). Leave periods are the two halves of it. */
  @ApiPropertyOptional({ example: 4 }) @IsOptional() @IsInt() @Min(1) @Max(12) fyStartMonth?: number;
}

export class DepartmentDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(60) name: string;
  @ApiProperty() @Matches(/^[A-Za-z]{2,6}$/, { message: 'Code must be 2–6 letters' }) code: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) headId?: string;
}

export class UpdateDepartmentDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(60) name?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^[A-Za-z]{2,6}$/) code?: string;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(40) headId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class DesignationDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(80) name: string;
}

export class UpdateDesignationDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(80) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class HolidayDto {
  @ApiProperty({ example: '2026-11-08' }) @IsISO8601({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/) date: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(80) name: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() optional?: boolean;
}

