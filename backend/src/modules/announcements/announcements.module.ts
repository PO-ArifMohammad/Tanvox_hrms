import { Module } from '@nestjs/common';
import { AnnouncementsController } from './api/announcements.controller';
import { AnnouncementsService } from './application/announcements.service';

@Module({ controllers: [AnnouncementsController], providers: [AnnouncementsService] })
export class AnnouncementsModule {}
