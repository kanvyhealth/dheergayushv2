import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type RefreshTokenDocument = HydratedDocument<RefreshToken>;

/**
 * A single issued refresh token.
 *
 * Stored as a SHA-256 hash, never in the clear: this collection is the one thing that
 * would let an attacker with read access to the database mint sessions for every user
 * on the platform.
 *
 * Tokens rotate. Presenting one consumes it and issues a replacement, linked by
 * `familyId` so the whole chain from a single login can be revoked at once. Presenting
 * an already-consumed token means the token leaked and is being replayed — the service
 * revokes the entire family rather than the one token, because at that point we cannot
 * tell which holder is the legitimate one.
 */
@Schema({ timestamps: true, collection: 'refreshTokens' })
export class RefreshToken {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  /** SHA-256 of the token. Unique so a replay cannot create a second row. */
  @Prop({ type: String, required: true, unique: true })
  tokenHash!: string;

  /** Every token descended from one login shares this. Revoked as a unit. */
  @Prop({ type: String, required: true, index: true })
  familyId!: string;

  /** Set when the token is exchanged. A second exchange is a replay. */
  @Prop({ type: Date, default: null })
  usedAt!: Date | null;

  @Prop({ type: Date, default: null })
  revokedAt!: Date | null;

  /** Why it was revoked — `logout`, `rotated`, `reuse_detected`, `admin`. */
  @Prop({ type: String, default: null })
  revokedReason!: string | null;

  @Prop({ type: Date, required: true })
  expiresAt!: Date;
}

export const RefreshTokenSchema = SchemaFactory.createForClass(RefreshToken);

/**
 * Mongo removes each document once it expires, so this collection does not grow
 * without bound and a stale token cannot be replayed years later. `expireAfterSeconds:
 * 0` means "delete at the time in this field".
 */
RefreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
