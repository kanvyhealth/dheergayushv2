import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type PushDeliveryDocument = HydratedDocument<PushDelivery>;

export const PUSH_OUTCOMES = ['sent', 'failed', 'not_configured', 'no_devices'] as const;
export type PushOutcome = (typeof PUSH_OUTCOMES)[number];

/**
 * One record per attempt to reach one device.
 *
 * This is an **append-only event log**, not a second home for mutable state — the same
 * shape as `audit`, and it does not offend rule 1 for the same reason. It exists
 * because a ring that never arrives is the failure this whole phase is about, and
 * "did we even try" is otherwise unanswerable after the fact.
 *
 * It is also what makes the fan-out testable with no FCM credentials: with messaging
 * unconfigured every attempt is recorded here with `outcome: 'not_configured'` and the
 * exact payload that would have gone out, so the shape of the message — data-only, high
 * priority — is verifiable even though nothing leaves the process.
 */
@Schema({ timestamps: true, collection: 'pushDeliveries' })
export class PushDelivery {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  /** What this push was about. Matches `data.type` in the payload. */
  @Prop({ type: String, required: true, index: true })
  type!: string;

  /** The entity the push refers to — a consultation id today. */
  @Prop({ type: Types.ObjectId, default: null, index: true })
  entityId!: Types.ObjectId | null;

  @Prop({ type: String, required: true, enum: ['ios', 'android', 'web'] })
  platform!: 'ios' | 'android' | 'web';

  /**
   * The registration token, truncated.
   *
   * Enough to correlate a delivery with a device in support, not enough to send to it.
   * A full FCM token is a capability: anyone holding it can ring that handset.
   */
  @Prop({ type: String, required: true })
  tokenFingerprint!: string;

  @Prop({ type: String, required: true, enum: PUSH_OUTCOMES })
  outcome!: PushOutcome;

  /**
   * The data payload as sent. Strings only — FCM data messages carry nothing else.
   *
   * Never logged. `redact.ts` covers the logger; this collection is storage, and it is
   * subject to the same retention rules as the consultation it refers to.
   */
  @Prop({ type: Object, required: true })
  data!: Record<string, string>;

  /** FCM's error code, when it gave one. Never the token, never the payload. */
  @Prop({ type: String, default: null })
  error!: string | null;
}

export const PushDeliverySchema = SchemaFactory.createForClass(PushDelivery);

/** The support query: "did this consultation ring, and where?" */
PushDeliverySchema.index({ entityId: 1, createdAt: -1 });
