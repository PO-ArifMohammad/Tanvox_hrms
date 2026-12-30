import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, Matches, Max, Min, ValidateNested } from 'class-validator';

export class CreateRunDto {
  @ApiProperty() @IsInt() @Min(2000) @Max(2100) year: number;
  @ApiProperty() @IsInt() @Min(1) @Max(12) month: number;
}

export class PayrollConfigDto {
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(30) @Max(100) basicPercentOfGross?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(100) hraPercentOfBasic?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() pfEnabled?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() pfCapAtCeiling?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() esiEnabled?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() ptEnabled?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() lopForAbsence?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(28) payDay?: number;
}

export class SalaryStructureDto {
  @ApiProperty() @Matches(/^\d{4}-\d{2}-\d{2}$/) effectiveFrom: string;
  @ApiProperty() @IsInt() @Min(0) @Max(10_000_000) monthlyGross: number;
  @ApiPropertyOptional({ description: 'Omit to split automatically using payroll settings' }) @IsOptional() @IsInt() @Min(0) basic?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(10_000_000) hra?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(10_000_000) conveyance?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(10_000_000) otherAllowance?: number;
}

export class DeclarationDto {
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(10_000_000) section80C?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(10_000_000) section80D?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(100_000_000) annualRentPaid?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() metroCity?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(10_000_000) homeLoanInterest?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(10_000_000) otherDeductions?: number;
}

export class TaxSettingsDto {
  @ApiProperty() @IsInt() @Min(2000) @Max(2100) fiscalYear: number;
  @ApiProperty({ enum: ['OLD', 'NEW'] }) @IsIn(['OLD', 'NEW']) regime: 'OLD' | 'NEW';
  @ApiPropertyOptional({ type: DeclarationDto }) @IsOptional() @ValidateNested() @Type(() => DeclarationDto) declaration?: DeclarationDto;
}

export class FyQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(2000) @Max(2100) fiscalYear?: number;
}
