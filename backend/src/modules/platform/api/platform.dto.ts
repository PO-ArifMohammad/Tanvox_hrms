import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { ArrayUnique, IsArray, IsBoolean, IsEmail, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { PageQuery } from '../../../shared';

export const INDIAN_STATES = ['AP', 'AS', 'BR', 'CG', 'DL', 'GA', 'GJ', 'HR', 'HP', 'JH', 'KA', 'KL', 'MP', 'MH', 'MN', 'ML', 'MZ', 'NL', 'OD', 'PB', 'PY', 'RJ', 'SK', 'TN', 'TS', 'TR', 'UP', 'UK', 'WB'];

export class CompanyQuery extends PageQuery {
  @IsOptional() @IsIn(['TRIAL', 'ACTIVE', 'SUSPENDED']) status?: 'TRIAL' | 'ACTIVE' | 'SUSPENDED';
}

export class UpdateCompanyDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(120) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) legalName?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) address?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(INDIAN_STATES) state?: string;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => !!v) @Matches(/^\d{2}[A-Z]{5}\d{4}[A-Z]\dZ[A-Z\d]$/, { message: 'GSTIN format is invalid' }) gstin?: string;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => !!v) @Matches(/^[A-Z]{5}\d{4}[A-Z]$/, { message: 'PAN format is invalid' }) pan?: string;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((_, v) => !!v) @Matches(/^[A-Z]{4}\d{5}[A-Z]$/, { message: 'TAN format is invalid' }) tan?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) pfRegNo?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) esiRegNo?: string;
}

export class SetStatusDto {
  @ApiProperty({ enum: ['TRIAL', 'ACTIVE', 'SUSPENDED'] }) @IsIn(['TRIAL', 'ACTIVE', 'SUSPENDED']) status: 'TRIAL' | 'ACTIVE' | 'SUSPENDED';
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) reason?: string;
}

export class ChangePlanDto {
  @ApiProperty() @IsString() @MaxLength(40) planId: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) note?: string;
}

export class CreatePlanDto {
  @ApiProperty() @Matches(/^[A-Za-z][A-Za-z0-9_]{1,19}$/) code: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(40) name: string;
  @ApiProperty() @IsInt() @Min(0) @Max(10_000_000) monthlyPrice: number;
  @ApiProperty() @IsInt() @Min(1) @Max(10_000_000) maxEmployees: number;
  @ApiProperty({ type: [String] }) @IsArray() @ArrayUnique() @IsString({ each: true }) modules: string[];
  @ApiProperty({ type: [String] }) @IsArray() @IsString({ each: true }) @MaxLength(80, { each: true }) features: string[];
}

export class UpdatePlanDto extends PartialType(CreatePlanDto) {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
