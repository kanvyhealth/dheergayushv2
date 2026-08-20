import { Body, Controller, Get, HttpCode, Post, Put, Query } from '@nestjs/common';
import type { Types } from 'mongoose';
import type {
  CountResponse,
  NotificationList,
  NotificationPreferences,
} from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { CurrentUserId } from '../auth/auth.decorators';
import { CHANNELS, type Channel } from './notification.schema';
import { NOTIFICATION_CATALOGUE } from './notification-types';
import { NotificationsService } from './notifications.service';

/**
 * The notification centre.
 *
 * Nothing here takes a user id — everything is scoped to the verified token, so there
 * is no notification belonging to somebody else that could be read or marked.
 */
@Controller()
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  /** The REST equivalent of `notification:new` (spec P3). */
  @Get('me/notifications')
  async list(
    @CurrentUserId() userId: Types.ObjectId,
    @Query() query: Record<string, string | undefined>,
  ): Promise<NotificationList> {
    const result = await this.notifications.list(userId, {
      page: Number(query['page']) || undefined,
      limit: Number(query['limit']) || undefined,
      unreadOnly: query['unread'] === 'true',
    });

    return {
      data: result.data,
      meta: { page: result.page, limit: result.limit, total: result.total },
      // The badge, so a client need not page through everything to count it.
      unread: result.unread,
    };
  }

  @Post('me/notifications/read')
  @HttpCode(200)
  async markRead(
    @CurrentUserId() userId: Types.ObjectId,
    @Body() body: { notificationId?: string },
  ): Promise<CountResponse> {
    return { count: await this.notifications.markRead(userId, body?.notificationId) };
  }

  /**
   * Preferences, with the transactional ones listed read-only.
   *
   * They are included rather than hidden: a patient should be able to see that a
   * refund notice exists and *why* they cannot turn it off, rather than wondering
   * where the toggle went.
   */
  @Get('me/notification-preferences')
  async getPreferences(
    @CurrentUserId() userId: Types.ObjectId,
  ): Promise<NotificationPreferences> {
    const stored = await this.notifications.preferences(userId);

    const preferences: Record<string, unknown> = {};

    for (const [type, definition] of Object.entries(NOTIFICATION_CATALOGUE)) {
      preferences[type] = {
        channels: stored[type] ?? definition.defaultChannels,
        // The client greys these out. The API refuses them regardless.
        locked: definition.transactional,
      };
    }

    return { preferences };
  }

  @Put('me/notification-preferences')
  @HttpCode(200)
  async setPreference(
    @CurrentUserId() userId: Types.ObjectId,
    @Body() body: { type?: string; channels?: string[] },
  ): Promise<NotificationPreferences> {
    if (!body?.type || !Array.isArray(body.channels)) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, 'type and channels are required.', 422);
    }

    const invalid = body.channels.filter(
      (channel) => !CHANNELS.includes(channel as Channel),
    );

    if (invalid.length > 0) {
      throw new AppException(
        ErrorCode.VALIDATION_FAILED,
        `Unknown notification channel: ${invalid.join(', ')}.`,
        422,
        { allowed: CHANNELS },
      );
    }

    // Throws 422 for a transactional type — see `NotificationsService.setPreference`.
    await this.notifications.setPreference(userId, body.type, body.channels as Channel[]);

    return this.getPreferences(userId);
  }
}
