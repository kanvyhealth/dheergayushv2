import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { PinoLogger } from 'nestjs-pino';
import { SERVER_EVENTS } from '@dheergayush/contracts';
import type { Notification as NotificationDto } from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { RealtimeService } from '../realtime/realtime.service';
import { SettingsService } from '../settings/settings.module';
import { UsersService } from '../users/users.service';
import { EmailChannel, InAppChannel, PushChannel, SmsChannel } from './channels';
import type { NotificationChannel } from './channels';
import { Notification, type Channel, type NotificationDocument } from './notification.schema';
import {
  NOTIFICATION_CATALOGUE,
  renderNotification,
  type NotificationType,
} from './notification-types';

export interface NotifyOptions {
  /** Overrides the type's defaults. Preferences are still applied on top. */
  channels?: Channel[];
  /**
   * Makes the send idempotent.
   *
   * Anything scheduled must pass one. The unique partial index on `dedupeKey` is the
   * guard — not an application-level "have I sent this?", which two instances running
   * the same job can both answer "no" to in the same millisecond.
   */
  dedupeKey?: string;
}

export interface NotifyResult {
  notificationId: string | null;
  delivered: Channel[];
  suppressed: Channel[];
  /** True when a `dedupeKey` collided — the message had already been sent. */
  duplicate: boolean;
}

/**
 * **One call site for telling somebody something**: `notify(userId, type, data)`.
 *
 * The shape the phase asks for, and the reason is forward-looking: the deferred v2
 * features — medicine reminders, health tips, wellness nudges — should be a new entry
 * in `NOTIFICATION_CATALOGUE` and a new case in `renderNotification`, not a new
 * service, a new socket event and a new set of preference toggles. Everything about
 * *how* a message travels lives behind `NotificationChannel`.
 *
 * Three rules hold here:
 *
 * 1. **The record is written first, and always.** It is the fact that we decided to
 *    tell somebody something. Whether a transport reached them is a different question,
 *    answered per-channel and logged.
 * 2. **A transport failure never propagates.** An order confirmation email that cannot
 *    be sent must not roll back a confirmed order.
 * 3. **Transactional messages ignore preferences** (task 4). A patient can silence a
 *    health tip; they cannot silence a refund.
 */
@Injectable()
export class NotificationsService {
  private readonly channels: Map<Channel, NotificationChannel>;

  constructor(
    @InjectModel(Notification.name)
    private readonly notifications: Model<Notification>,
    private readonly users: UsersService,
    private readonly settings: SettingsService,
    private readonly realtime: RealtimeService,
    inapp: InAppChannel,
    push: PushChannel,
    sms: SmsChannel,
    email: EmailChannel,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(NotificationsService.name);
    this.channels = new Map(
      [inapp, push, sms, email].map((channel) => [channel.name, channel]),
    );
  }

  /**
   * Tells a user something.
   *
   * Resolves. Callers are on the critical path of a payment, a consultation or an
   * order, and none of them should be able to fail because a notification could not
   * be delivered.
   */
  async notify(
    userId: Types.ObjectId,
    type: NotificationType,
    data: Record<string, unknown> = {},
    options: NotifyOptions = {},
  ): Promise<NotifyResult> {
    try {
      return await this.send(userId, type, data, options);
    } catch (error) {
      this.logger.error({ err: error, type, userId: userId.toString() }, 'notify failed');
      return { notificationId: null, delivered: [], suppressed: [], duplicate: false };
    }
  }

  private async send(
    userId: Types.ObjectId,
    type: NotificationType,
    data: Record<string, unknown>,
    options: NotifyOptions,
  ): Promise<NotifyResult> {
    const definition = NOTIFICATION_CATALOGUE[type];
    const rendered = renderNotification(type, data);

    const user = await this.users.requireById(userId);

    /*
      Preferences, with the one exception that matters.

      A transactional type ignores them entirely — see `NOTIFICATION_CATALOGUE`. For
      everything else, a channel the patient has turned off is dropped, and `inapp` is
      never dropped: the notification centre is where a message they opted out of
      *receiving* is still available to read.
    */
    const requested = options.channels ?? definition.defaultChannels;

    const wanted = definition.transactional
      ? requested
      : requested.filter(
          (channel) => channel === 'inapp' || this.allows(user.notificationPreferences, type, channel),
        );

    const suppressed = requested.filter((channel) => !wanted.includes(channel));

    // ---- the record, written before any transport runs ----
    let record: NotificationDocument;

    try {
      record = await this.notifications.create({
        userId,
        type,
        title: rendered.title,
        body: rendered.body,
        data,
        // `queued` now, resolved after dispatch. A crash between the two leaves
        // evidence of what was in flight rather than a row claiming nothing was tried.
        channels: wanted.map((channel) => ({ channel, status: 'queued', sentAt: null })),
        dedupeKey: options.dedupeKey ?? null,
      });
    } catch (error) {
      if (isDuplicateKey(error)) {
        // Somebody — or some other instance — already sent this exact thing. The
        // unique index is the guard, and this is the guard doing its job.
        this.logger.debug({ type, dedupeKey: options.dedupeKey }, 'notification deduplicated');
        return { notificationId: null, delivered: [], suppressed, duplicate: true };
      }
      throw error;
    }

    // The badge, live. Its REST equivalent is `GET /me/notifications` (spec P3).
    this.realtime.emit(RealtimeService.userRoom(userId.toString()), SERVER_EVENTS.NOTIFICATION_NEW, {
      id: record._id.toString(),
      type,
      title: rendered.title,
      body: rendered.body,
    });

    // ---- the transports ----
    const message = {
      userId,
      type,
      title: rendered.title,
      body: rendered.body,
      data,
      recipient: { phone: user.phone, email: user.email, name: user.name },
    };

    const outcomes = await Promise.all(
      wanted.map(async (name) => {
        const channel = this.channels.get(name);
        if (!channel) return { name, sent: false };

        // Each channel resolves on its own; this catch is for a bug in one, not for
        // an expected failure.
        const result = await channel
          .send(message)
          .catch((error: unknown) => {
            this.logger.error({ err: error, channel: name, type }, 'channel threw');
            return { sent: false };
          });

        return { name, sent: result.sent };
      }),
    );

    const delivered = outcomes.filter((outcome) => outcome.sent).map((outcome) => outcome.name);
    const sentAt = new Date();

    await this.notifications.updateOne(
      { _id: record._id },
      {
        $set: {
          channels: outcomes.map((outcome) => ({
            channel: outcome.name,
            status: outcome.sent ? 'sent' : 'failed',
            sentAt: outcome.sent ? sentAt : null,
          })),
        },
      },
    );

    this.logger.info(
      { type, userId: userId.toString(), delivered, wanted },
      'notification dispatched',
    );

    return { notificationId: record._id.toString(), delivered, suppressed, duplicate: false };
  }

  /** A patient's stored preference, defaulting to on. */
  private allows(
    preferences: Record<string, string[]> | undefined,
    type: string,
    channel: Channel,
  ): boolean {
    const configured = preferences?.[type];
    return configured === undefined ? true : configured.includes(channel);
  }

  // ------------------------------------------------------------------ reading --

  async list(
    userId: Types.ObjectId,
    options: { page?: number; limit?: number; unreadOnly?: boolean } = {},
  ): Promise<{ data: NotificationDto[]; total: number; page: number; limit: number; unread: number }> {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(50, Math.max(1, options.limit ?? 20));

    const filter = { userId, ...(options.unreadOnly ? { readAt: null } : {}) };

    const [total, unread, rows] = await Promise.all([
      this.notifications.countDocuments(filter),
      this.notifications.countDocuments({ userId, readAt: null }),
      this.notifications
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    return { data: rows.map(toDto), total, page, limit, unread };
  }

  /** Marks one, or everything. Scoped to the caller, so there is no id to guess at. */
  async markRead(userId: Types.ObjectId, notificationId?: string): Promise<number> {
    const filter = {
      userId,
      readAt: null,
      ...(notificationId
        ? { _id: Types.ObjectId.isValid(notificationId) ? new Types.ObjectId(notificationId) : null }
        : {}),
    };

    const result = await this.notifications.updateMany(filter, { $set: { readAt: new Date() } });
    return result.modifiedCount;
  }

  /**
   * Sets which channels a type may use.
   *
   * Refuses to disable a transactional one, with a message that says why rather than
   * silently accepting and ignoring it — a preference that appears to save and does
   * nothing is worse than one that is refused.
   */
  async setPreference(
    userId: Types.ObjectId,
    type: string,
    channels: Channel[],
  ): Promise<Record<string, Channel[]>> {
    const definition = NOTIFICATION_CATALOGUE[type as NotificationType];

    if (definition?.transactional) {
      throw new AppException(
        ErrorCode.VALIDATION_FAILED,
        'This notification is part of a payment, a consultation or a delivery and cannot be turned off.',
        422,
        { type },
      );
    }

    return (await this.users.setNotificationPreference(
      userId,
      type,
      channels,
    )) as Record<string, Channel[]>;
  }

  /** The caller's stored preferences. An absent type means "use the defaults". */
  async preferences(userId: Types.ObjectId): Promise<Record<string, Channel[]>> {
    return (await this.users.notificationPreferences(userId)) as Record<string, Channel[]>;
  }

  /** Support contacts, for the email templates. */
  async supportContacts(): Promise<{ email: string; phone: string }> {
    const settings = await this.settings.current();
    return { email: settings.supportEmail, phone: settings.supportPhone };
  }
}

function toDto(record: NotificationDocument): NotificationDto {
  return {
    id: record._id.toString(),
    type: record.type,
    title: record.title,
    body: record.body,
    data: record.data,
    channels: record.channels.map((state) => ({
      channel: state.channel,
      status: state.status,
      sentAt: state.sentAt?.toISOString() ?? null,
    })),
    readAt: record.readAt?.toISOString() ?? null,
    createdAt: (record.get('createdAt') as Date).toISOString(),
  };
}

function isDuplicateKey(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000;
}
