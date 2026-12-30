import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { PageQuery } from '../../../shared';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class ApplyLeaveDto {
  @ApiProperty() @IsString() @MaxLength(40) leaveTypeId: string;
  @ApiProperty({ example: '2026-07-06' }) @Matches(DATE, { message: 'Use YYYY-MM-DD' }) fromDate: string;
  @ApiProperty({ example: '2026-07-10' }) @Matches(DATE, { message: 'Use YYYY-MM-DD' }) toDate: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() halfDay?: boolean;
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(500) reason: string;
}

export class ApproveDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class RejectDto {
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(300) note: string;
}

export class LeaveQuery extends PageQuery {
  @IsOptional() @IsIn(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']) status?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  @IsOptional() @IsString() @MaxLength(40) employeeId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(2000) @Max(2100) year?: number;
}

export class YearQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(2000) @Max(2100) year?: number;
}

/** Leave period key: YYYYMM of the half-year's first month, e.g. 202604. */
export class PeriodQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(200001) @Max(210012) period?: number;
}

export class AllocationItemDto {
  @ApiProperty() @IsString() @MaxLength(40) leaveTypeId: string;
  @ApiProperty() @IsNumber() @Min(0) @Max(183) days: number;
}

export class SetAllocationsDto {
  @ApiProperty() @IsInt() @Min(200001) @Max(210012) period: number;
  @ApiProperty({ type: 'array', items: { type: 'object' } }) @IsArray() @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => AllocationItemDto) items: AllocationItemDto[];
}


export class OnLeaveQuery {
  @IsOptional() @Matches(DATE) date?: string;
}

export class LeaveTypeDto {
  @ApiProperty() @Matches(/^[A-Za-z]{2,6}$/, { message: 'Code must be 2–6 letters' }) code: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(40) name: string;
  @ApiProperty() @IsNumber() @Min(0) @Max(365) annualQuota: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isPaid?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() unlimited?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() carryForward?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(365) maxCarryForward?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() allowHalfDay?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(720) minNoticeHours?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() countsAsPresent?: boolean;
}

export class UpdateLeaveTypeDto extends PartialType(LeaveTypeDto) {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class AdjustBalanceDto {
  @ApiProperty() @IsString() @MaxLength(40) employeeId: string;
  @ApiProperty() @IsString() @MaxLength(40) leaveTypeId: string;
  @ApiProperty() @IsInt() @Min(200001) @Max(210012) period: number;
  @ApiProperty({ description: 'Positive to credit, negative to debit; multiples of 0.5' }) @IsNumber() @Min(-365) @Max(365) days: number;
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(200) reason: string;
}
