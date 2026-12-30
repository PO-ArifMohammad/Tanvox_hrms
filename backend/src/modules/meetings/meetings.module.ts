import { Module } from '@nestjs/common';
import { EmployeesModule } from '../employees';
import { MeetingsController } from './api/meetings.controller';
import { MeetingsService } from './application/meetings.service';

@Module({ imports: [EmployeesModule], controllers: [MeetingsController], providers: [MeetingsService] })
export class MeetingsModule {}
