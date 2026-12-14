import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Env } from '../config/env';
import { NotificationsService } from '../notifications/notifications.service';
import { AdminConfirmations } from './admin-confirmations';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';
import {
  PASSWORD_RESET_CONFIRMATIONS,
  PasswordResetsService,
} from './password-resets.service';
import {
  PlatformAdminsController,
  PlatformPasswordResetsController,
} from './platform-admins.controller';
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
    PlatformPasswordResetsController,
    AnalyticsController,
    PlatformNotificationsController,
    MyNotificationsController,
  ],
  providers: [
    PlatformService,
    PlatformAdminsService,
    AnalyticsService,
    AdminConfirmations,
    PasswordResetsService,
    {
      provide: PASSWORD_RESET_CONFIRMATIONS,
      useFactory: (config: ConfigService<Env, true>) =>
        new AdminConfirmations(config),
      inject: [ConfigService],
    },
    NotificationsService,
  ],
  exports: [PlatformService, NotificationsService],
})
export class PlatformModule {}
