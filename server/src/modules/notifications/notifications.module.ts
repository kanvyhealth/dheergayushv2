import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { UsersModule } from '../users/users.module';
import { EmailChannel, InAppChannel, PushChannel, SmsChannel } from './channels';
import { Notification, NotificationSchema } from './notification.schema';
import { NotificationsService } from './notifications.service';
import { PushDelivery, PushDeliverySchema } from './push-delivery.schema';
import { NotificationsController } from './notifications.controller';
import { PushService } from './push.service';

/**
 * The push half of the ring fan-out.
 *
 * Imports `UsersModule` for the device-token lookup rather than pulling in the
 * `DeviceToken` model directly — modules own their schemas, and cross-module reads go
 * through the owning service (CLAUDE.md, Conventions).
 *
 * Phase 9 extends this with in-app notifications and order updates. It is a module of
 * its own from the start because the ring is not a consultation concern: consultations
 * decide that a doctor should be told, and this decides how a phone finds out.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PushDelivery.name, schema: PushDeliverySchema },
      { name: Notification.name, schema: NotificationSchema },
    ]),
    UsersModule,
  ],
  controllers: [NotificationsController],
  providers: [
    PushService,
    NotificationsService,
    // The transports. Registered as classes so a new channel is a new provider here
    // and nothing else — the dispatch loop reads them from a map.
    InAppChannel,
    PushChannel,
    SmsChannel,
    EmailChannel,
  ],
  exports: [PushService, NotificationsService],
})
export class NotificationsModule {}
