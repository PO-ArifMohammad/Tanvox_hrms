import { Module } from '@nestjs/common';
import { EmployeesModule } from '../employees';
import { IdentityModule } from '../identity';
import { OrganizationModule } from '../organization';
import { NotificationsController } from './api/notifications.controller';
import { NotificationListeners } from './application/notification.listeners';
import { NotificationsService } from './application/notifications.service';

@Module({
  imports: [IdentityModule, EmployeesModule, OrganizationModule],
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationListeners],
})
export class NotificationsModule {}
