import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type DeviceTokenDocument = HydratedDocument<DeviceToken>;

/**
 * An FCM registration token (docs/data-model.md, `deviceTokens`).
 *
 * These are what make call ringing work when the Flutter app is backgrounded and
 * holds no socket (spec 6.1) — the server fans the ring out over Socket.io and FCM in
 * parallel, and only the FCM half reaches a phone with the app closed.
 */
@Schema({ timestamps: true, collection: 'deviceTokens' })
export class DeviceToken {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  /**
   * Unique across users, not per user: FCM reissues a token to whichever app
   * instance holds it, so the same string arriving for a second user means the
   * device changed hands and the old owner must lose it.
   */
  @Prop({ type: String, required: true, unique: true })
  token!: string;

  @Prop({ type: String, required: true, enum: ['ios', 'android', 'web'] })
  platform!: 'ios' | 'android' | 'web';

  @Prop({ type: Date, required: true, default: () => new Date() })
  lastSeenAt!: Date;
}

export const DeviceTokenSchema = SchemaFactory.createForClass(DeviceToken);

DeviceTokenSchema.index({ userId: 1, platform: 1 });
