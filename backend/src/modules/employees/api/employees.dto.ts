import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsEmail, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { COMPANY_ROLES, PageQuery, SHIFT_KEYS } from '../../../shared';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class EmployeeQuery extends PageQuery {
  @IsOptional() @IsString() @MaxLength(40) departmentId?: string;
  @IsOptional() @IsString() @MaxLength(40) managerId?: string;
  @IsOptional() @IsIn(['ACTIVE', 'INACTIVE', 'EXITED']) status?: 'ACTIVE' | 'INACTIVE' | 'EXITED';
}

export class CreateEmployeeDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(60) firstName: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(60) lastName: string;
  @ApiProperty() @IsEmail() @MaxLength(120) email: string;
  @ApiProperty() @Matches(/^\+?[\d\s-]{8,20}$/, { message: 'Enter a valid mobile number' }) mobile: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(40) departmentId: string;
  @ApiPropertyOptional({ description: 'Required unless newDesignation is given' }) @ValidateIf((o) => !o.newDesignation) @IsString() @MinLength(1) designationId?: string;
  @ApiPropertyOptional({ description: '"Other" designation: created for the company if it does not exist yet' })
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) newDesignation?: string;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(40) managerId?: string | null;
  @ApiProperty({ example: '2026-07-01' }) @Matches(DATE, { message: 'Use YYYY-MM-DD' }) joinedOn: string;
  @ApiPropertyOptional({ enum: ['FULL_TIME', 'CONTRACT', 'INTERN'] }) @IsOptional() @IsIn(['FULL_TIME', 'CONTRACT', 'INTERN']) employmentType?: 'FULL_TIME' | 'CONTRACT' | 'INTERN';
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => v !== null) @Matches(DATE) dateOfBirth?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) gender?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) address?: string | null;
  @ApiPropertyOptional({ description: 'Full-time employees only' }) @IsOptional() @ValidateIf((_, v) => !!v) @Matches(/^\d{12}$/, { message: 'Aadhaar must be 12 digits' }) aadhaar?: string | null;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => !!v) @Matches(/^[A-Za-z]{5}\d{4}[A-Za-z]$/, { message: 'PAN format is invalid' }) pan?: string | null;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => !!v) @Matches(/^\d{12}$/, { message: 'UAN must be 12 digits' }) uan?: string | null;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => !!v) @Matches(/^\d{10,17}$/, { message: 'ESI number must be 10–17 digits' }) esiNumber?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) bankName?: string | null;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => !!v) @Matches(/^\d{9,18}$/, { message: 'Account number must be 9–18 digits' }) bankAccount?: string | null;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => !!v) @Matches(/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/, { message: 'IFSC format is invalid' }) ifsc?: string | null;
  @ApiPropertyOptional({ enum: ['OLD', 'NEW'] }) @IsOptional() @IsIn(['OLD', 'NEW']) taxRegime?: 'OLD' | 'NEW';
  @ApiPropertyOptional({ enum: SHIFT_KEYS }) @IsOptional() @IsIn(SHIFT_KEYS) shift?: (typeof SHIFT_KEYS)[number];
  @ApiPropertyOptional({ enum: COMPANY_ROLES, description: 'Which roles the caller may give is decided by CREATES_LOGINS_FOR' })
  @IsOptional() @IsIn(COMPANY_ROLES) role?: (typeof COMPANY_ROLES)[number];
  @ApiPropertyOptional({ description: 'Initial monthly gross salary (₹)' }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10_000_000) monthlyGross?: number;
}

export class UpdateEmployeeDto extends PartialType(CreateEmployeeDto) {}

export class AnnouncementAccessDto {
  @ApiProperty() @IsBoolean() enabled: boolean;
}

export class UpdateSelfDto {
  @ApiPropertyOptional() @IsOptional() @Matches(/^\+?[\d\s-]{8,20}$/) mobile?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) address?: string | null;
}

export class SetEmployeeStatusDto {
  @ApiProperty({ enum: ['ACTIVE', 'INACTIVE'] }) @IsIn(['ACTIVE', 'INACTIVE']) status: 'ACTIVE' | 'INACTIVE';
}

export class ExitEmployeeDto {
  @ApiProperty() @Matches(DATE) exitedOn: string;
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(300) reason: string;
}

export class UploadDocumentDto {
  @ApiProperty({ example: 'Offer Letter' }) @IsString() @MinLength(2) @MaxLength(60) type: string;
}
