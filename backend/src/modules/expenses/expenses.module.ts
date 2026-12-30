import { Module } from '@nestjs/common';
import { OrganizationModule } from '../organization';
import { ExpensesController } from './api/expenses.controller';
import { ExpensesFacade } from './application/expenses.facade';
import { ExpensesService } from './application/expenses.service';

@Module({
  imports: [OrganizationModule],
  controllers: [ExpensesController],
  providers: [ExpensesService, ExpensesFacade],
  exports: [ExpensesFacade],
})
export class ExpensesModule {}
