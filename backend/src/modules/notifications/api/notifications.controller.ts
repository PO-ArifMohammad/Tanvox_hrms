import { Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { NotificationsService } from '../application/notifications.service';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@Query('unread') unread?: string) {
    return this.notifications.list(unread === 'true');
  }

  @Post('read-all')
  @HttpCode(204)
  readAll() {
    return this.notifications.markAllRead();
  }

  @Post(':id/read')
  @HttpCode(204)
  read(@Param('id') id: string) {
    return this.notifications.markRead(id);
  }
}
