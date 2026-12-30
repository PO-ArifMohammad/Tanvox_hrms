import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query, Res, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import type { Response } from 'express';
import { MAX_UPLOAD_BYTES, P, PageQuery, PlanFeature, RequireAny } from '../../../shared';
import { ExpensesService } from '../application/expenses.service';
import { EXPENSE_CATEGORIES } from '../events';

class SubmitExpenseDto {
  @ApiProperty({ enum: EXPENSE_CATEGORIES }) @IsIn(EXPENSE_CATEGORIES) category: string;
  @ApiProperty() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) @Max(1_000_000) amount: number;
  @ApiProperty() @Matches(/^\d{4}-\d{2}-\d{2}$/) expenseDate: string;
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(500) description: string;
}

class ReviewExpenseDto {
  @ApiProperty() @IsBoolean() approve: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) note?: string;
}

class ExpenseQuery extends PageQuery {
  @IsOptional() @IsIn(['PENDING', 'APPROVED', 'REJECTED', 'REIMBURSED']) status?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'REIMBURSED';
}

@ApiTags('Expenses')
@ApiBearerAuth()
@PlanFeature('expenses')
@Controller('expenses')
export class ExpensesController {
  constructor(private readonly expenses: ExpensesService) {}

  @Get('categories')
  @RequireAny(P.ExpensesSelf)
  categories() {
    return EXPENSE_CATEGORIES;
  }

  @Post()
  @RequireAny(P.ExpensesSelf)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('receipt', { limits: { fileSize: MAX_UPLOAD_BYTES } }))
  submit(@Body() dto: SubmitExpenseDto, @UploadedFile() receipt?: Express.Multer.File) {
    return this.expenses.submit(dto, receipt);
  }

  @Get('me')
  @RequireAny(P.ExpensesSelf)
  mine() {
    return this.expenses.mine();
  }

  @Get()
  @RequireAny(P.ExpensesApprove)
  list(@Query() q: ExpenseQuery) {
    return this.expenses.list(q);
  }

  @Post(':id/review')
  @RequireAny(P.ExpensesApprove)
  review(@Param('id') id: string, @Body() dto: ReviewExpenseDto) {
    return this.expenses.review(id, dto.approve, dto.note);
  }

  @Delete(':id')
  @RequireAny(P.ExpensesSelf)
  @HttpCode(204)
  withdraw(@Param('id') id: string) {
    return this.expenses.withdraw(id);
  }

  @Get(':id/receipt')
  @RequireAny(P.ExpensesSelf)
  async receipt(@Param('id') id: string, @Res({ passthrough: true }) res: Response) {
    const { name, stream } = await this.expenses.receipt(id);
    res.set('Content-Disposition', `attachment; filename="${encodeURIComponent(name)}"`);
    return new StreamableFile(stream);
  }
}
