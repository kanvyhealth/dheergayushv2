import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type DeletionRequestDocument = HydratedDocument<DeletionRequest>;

/**
 * A patient's request to have their account erased (DPDP Act 2023, phase 10 task 13).
 *
 * A record rather than an immediate deletion, because most of what is held cannot
 * lawfully be deleted on request — see `docs/data-retention.md`. What actually happens
 * needs a person to look at it, and the request needs to exist while they do.
 */
@Schema({ timestamps: true, collection: 'deletionRequests' })
export class DeletionRequest {
  /**
   * No `index: true` here — the indexes are declared at the bottom of this file.
   *
   * `@Prop({ index: true })` builds `userId_1`, and an unnamed `schema.index({userId:1})`
   * below wants the same auto-generated name with different options. Mongo refuses the
   * second with "an existing index has the same name", and it refuses it at
   * `syncIndexes()` — which runs at deploy, not at boot, so the uniqueness constraint
   * simply would not exist and nothing would say so.
   */
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId!: Types.ObjectId;

  @Prop({
    type: String,
    required: true,
    enum: ['pending', 'completed', 'rejected'],
    default: 'pending',
  })
  status!: 'pending' | 'completed' | 'rejected';

  /** The patient's own words. Optional — nobody has to justify the request. */
  @Prop({ type: String, default: null })
  reason!: string | null;

  @Prop({ type: Date, required: true, default: () => new Date() })
  requestedAt!: Date;

  @Prop({ type: Date, default: null })
  actionedAt!: Date | null;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  actionedBy!: Types.ObjectId | null;

  /** Shown to the patient. A refusal without a reason is not a refusal, it is silence. */
  @Prop({ type: String, default: null })
  rejectionReason!: string | null;
}

export const DeletionRequestSchema = SchemaFactory.createForClass(DeletionRequest);

/**
 * One open request per user.
 *
 * **Partial on `status`, not a unique index on `userId` alone.** A user may have a
 * request rejected and then make another — a plain unique index would refuse the second
 * one forever. And it is partial rather than sparse for the reason this codebase has now
 * hit four times: `status` always has a value, so a sparse index would skip nothing and
 * constrain every row including the settled ones.
 *
 * At the index rather than in the service, because two taps on a slow connection are two
 * concurrent inserts and an application-level check loses that race.
 */
DeletionRequestSchema.index(
  { userId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'pending' },
    // Named, so it cannot collide with a plain `userId_1` that a future
    // `@Prop({ index: true })` would create. See the note on `userId` above.
    name: 'one_open_request_per_user',
  },
);

/** The patient's own history, and the admin queue. */
DeletionRequestSchema.index({ userId: 1, requestedAt: -1 }, { name: 'requests_by_user' });
DeletionRequestSchema.index({ status: 1, requestedAt: 1 }, { name: 'requests_by_status' });
