import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { REFUND_REASON_VALUES, REFUND_STATUS_VALUES } from '@dheergayush/contracts';
import type { RefundReason, RefundStatus } from '@dheergayush/contracts';

export type RefundDocument = HydratedDocument<Refund>;

/**
 * A refund (docs/data-model.md).
 *
 * **Idempotency here is a unique index, not an `if` statement** — CLAUDE.md rule 6, and
 * the reason is that an `if` is a read followed by a write and two workers can interleave
 * between them. Two concurrent refund attempts for one consultation both read "no refund
 * yet", both decide to proceed, and the patient is paid twice. A unique index means the
 * database arbitrates: one insert wins, the other raises E11000, and the loser is caught
 * and reported as "already refunded".
 *
 * That path is exercised by a real concurrency test, not asserted by reading the schema.
 */
@Schema({ timestamps: true, collection: 'refunds' })
export class Refund {
  @Prop({ type: Types.ObjectId, ref: 'Payment', required: true, index: true })
  paymentId!: Types.ObjectId;

  /** The double-refund guard for consultations. See the index note at the bottom. */
  @Prop({ type: Types.ObjectId, default: null })
  consultationId!: Types.ObjectId | null;

  /** The same guard for store orders, which phase 8 uses. */
  @Prop({ type: Types.ObjectId, default: null })
  orderId!: Types.ObjectId | null;

  /** Paise, integer (rule 5). */
  @Prop({ type: Number, required: true })
  amount!: number;

  @Prop({ type: String, required: true, enum: REFUND_REASON_VALUES })
  reason!: RefundReason;

  @Prop({ type: String, default: null })
  razorpayRefundId!: string | null;

  @Prop({ type: String, required: true, enum: REFUND_STATUS_VALUES, default: 'pending' })
  status!: RefundStatus;

  /**
   * The user who initiated it, or null for `system`.
   *
   * Most refunds here are automatic — a ring that timed out, a doctor who rejected, a
   * video call that broke. Null means the machine decided, and that is a different thing
   * from an admin deciding, which is why it is recorded rather than defaulted away.
   */
  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  initiatedBy!: Types.ObjectId | null;
}

export const RefundSchema = SchemaFactory.createForClass(Refund);

/**
 * **Partial, not sparse.** This distinction is the whole guard and it is easy to get
 * wrong — `docs/data-model.md` says "UNIQUE SPARSE" and that would not have worked.
 *
 * A sparse index skips documents where the field is *missing*. It does **not** skip
 * documents where the field is present and `null`, and every field here has
 * `default: null`, so every store refund would carry an explicit `consultationId: null`
 * and the second one ever created would collide with the first. The guard would have
 * held for consultations and broken store refunds outright.
 *
 * A partial index with `$type` indexes only the documents that actually have a value,
 * which is what "sparse" was meant to mean. The integration suite proves both halves:
 * that two refunds for one consultation collide, and that many refunds with no
 * consultation coexist.
 */
RefundSchema.index(
  { consultationId: 1 },
  { unique: true, partialFilterExpression: { consultationId: { $type: 'objectId' } } },
);

RefundSchema.index(
  { orderId: 1 },
  { unique: true, partialFilterExpression: { orderId: { $type: 'objectId' } } },
);

RefundSchema.index(
  { razorpayRefundId: 1 },
  { unique: true, partialFilterExpression: { razorpayRefundId: { $type: 'string' } } },
);
