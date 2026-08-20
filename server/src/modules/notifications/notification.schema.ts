import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type NotificationDocument = HydratedDocument<Notification>;

/** Where a notification can go. One value per `NotificationChannel` implementation. */
export const CHANNELS = ['inapp', 'push', 'sms', 'email'] as const;
export type Channel = (typeof CHANNELS)[number];

export const CHANNEL_STATUSES = ['queued', 'sent', 'failed'] as const;
export type ChannelStatus = (typeof CHANNEL_STATUSES)[number];

/**
 * What happened on one transport.
 *
 * Per-channel rather than a single flag, because "the patient was notified" is not one
 * fact: the in-app row always lands, the push may find no device, and SMS may not be
 * configured at all. A support question is nearly always about one specific channel.
 */
@Schema({ _id: false })
export class NotificationChannelState {
  @Prop({ type: String, required: true, enum: CHANNELS })
  channel!: Channel;

  @Prop({ type: String, required: true, enum: CHANNEL_STATUSES, default: 'queued' })
  status!: ChannelStatus;

  @Prop({ type: Date, default: null })
  sentAt!: Date | null;
}

export const NotificationChannelStateSchema =
  SchemaFactory.createForClass(NotificationChannelState);

/**
 * One notification, as the patient sees it.
 *
 * **`type` is an open string, not an enum**, and that is the phase's instruction taken
 * literally: the deferred v2 features — medicine reminders, health tips, wellness plans —
 * must become new *values* here rather than new infrastructure. An enum in the database
 * would make each of them a migration.
 *
 * The row is written whether or not any transport succeeded. It is the record that we
 * decided to tell somebody something; whether their phone was reachable is a separate
 * question, answered by `pushDeliveries`.
 */
@Schema({ timestamps: true, collection: 'notifications' })
export class Notification {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: String, required: true, index: true })
  type!: string;

  /** Rendered at send time, not at read time — see `NotificationsService.notify`. */
  @Prop({ type: String, required: true })
  title!: string;

  @Prop({ type: String, required: true })
  body!: string;

  /**
   * Deep-link payload: ids only.
   *
   * **Never an address, a phone number, or a symptom.** A notification body travels to
   * a lock screen, an SMS gateway and an email relay, and none of those is a private
   * place. `e2e/phase-09.spec.ts` asserts it.
   */
  @Prop({ type: Object, default: {} })
  data!: Record<string, unknown>;

  /**
   * The transports attempted, after preferences were applied, and how each fared.
   *
   * Written `queued` before dispatch and updated afterwards, so a crash mid-send
   * leaves evidence of what was in flight rather than a row that claims nothing was
   * attempted.
   */
  @Prop({ type: [NotificationChannelStateSchema], default: [] })
  channels!: NotificationChannelState[];

  @Prop({ type: Date, default: null })
  readAt!: Date | null;

  /**
   * Set by anything scheduled, so a re-run cannot double-send.
   *
   * `reminder:{consultationId}:24h` — stable for a given (thing, occasion), so the
   * second attempt collides at the unique index below. Null for notifications that
   * are triggered by an event, where the event itself happens once.
   */
  @Prop({ type: String, default: null })
  dedupeKey!: string | null;
}

export const NotificationSchema = SchemaFactory.createForClass(Notification);

/** The notification centre: newest first. */
NotificationSchema.index({ userId: 1, createdAt: -1 });

/** The unread badge, which is read on every page load. */
NotificationSchema.index({ userId: 1, readAt: 1 });

/**
 * The idempotency guard for anything scheduled.
 *
 * A reminder job that runs twice — a restart mid-run, two instances, a cron that
 * overlaps — must send once. `dedupeKey` is unique where present, so the second insert
 * fails at the index rather than at an application-level "have I sent this?" check,
 * which two processes can both answer "no" to.
 *
 * Partial on `$type`, **not sparse**: sparse skips a *missing* field and this one
 * defaults to null. Three indexes had that bug in phase 5.
 */
NotificationSchema.index(
  { dedupeKey: 1 },
  { unique: true, partialFilterExpression: { dedupeKey: { $type: 'string' } } },
);
