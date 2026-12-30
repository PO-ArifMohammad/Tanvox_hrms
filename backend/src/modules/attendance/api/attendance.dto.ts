import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class MonthQuery {
  @Type(() => Number) @IsInt() @Min(2000) @Max(2100) year: number;
  @Type(() => Number) @IsInt() @Min(1) @Max(12) month: number;
}

export class ReportQuery extends MonthQuery {
  @ApiPropertyOptional({ enum: ['employees', 'management'], description: 'Omit for everyone' })
  @IsOptional() @IsIn(['employees', 'management']) group?: ReportGroup;
}
export type ReportGroup = 'employees' | 'management';

export class DailyQuery {
  @IsOptional() @Matches(DATE) date?: string;
  @IsOptional() @IsString() @MaxLength(40) departmentId?: string;
}

export class RegularizationDto {
  @ApiProperty() @Matches(DATE, { message: 'Use YYYY-MM-DD' }) date: string;
  @ApiProperty({ example: '09:15' }) @Matches(HHMM, { message: 'Use HH:mm' }) checkIn: string;
  @ApiProperty({ example: '18:30' }) @Matches(HHMM, { message: 'Use HH:mm' }) checkOut: string;
  @ApiProperty() @IsString() @MinLength(5) @MaxLength(300) reason: string;
}

export class ReviewDto {
  @ApiProperty() @IsBoolean() approve: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) note?: string;
}
