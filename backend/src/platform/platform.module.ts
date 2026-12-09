import { Module } from '@nestjs/common';
import { NotificationsService } from '../notifications/notifications.service';
import { AdminConfirmations } from './admin-confirmations';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';
import { PlatformAdminsController } from './platform-admins.controller';
import { PlatformAdminsService } from './platform-admins.service';
import {
  MyNotificationsController,
  PlatformController,
  PlatformNotificationsController,
} from './platform.controllers';
import { PlatformService } from './platform.service';

@Module({
  controllers: [
    PlatformController,
    PlatformAdminsController,
    AnalyticsController,
    PlatformNotificationsController,
    MyNotificationsController,
  ],
  providers: [
    PlatformService,
    PlatformAdminsService,
    AnalyticsService,
    AdminConfirmations,
    NotificationsService,
  ],
  exports: [PlatformService, NotificationsService],
})
export class PlatformModule {}
