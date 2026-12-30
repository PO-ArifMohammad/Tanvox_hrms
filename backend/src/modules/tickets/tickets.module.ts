import { Module } from '@nestjs/common';
import { EmployeesModule } from '../employees';
import { TicketsController } from './api/tickets.controller';
import { TicketsService } from './application/tickets.service';

@Module({ imports: [EmployeesModule], controllers: [TicketsController], providers: [TicketsService] })
export class TicketsModule {}
