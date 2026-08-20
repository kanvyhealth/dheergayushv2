import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { PAYMENT_STATUS_VALUES } from '@dheergayush/contracts';
import type { PaymentStatus } from '@dheergayush/contracts';

export type PaymentDocument = HydratedDocument<Payment>;

/** One webhook delivery, recorded so a replay can be recognised as a replay. */
@Schema({ _id: false })
export class WebhookEvent {
  @Prop({ type: String, required: true })
  event!: string;

  @Prop({ type: Date, required: true, default: () => new Date() })
  receivedAt!: Date;

  /**
   * SHA-256 of the raw body.
   *
   * The hash, not the body: a Razorpay payload carries the payer's contact details, and
   * this collection is read by support staff. The hash is enough to tell "we have seen
   * this exact delivery before" from "Razorpay sent us something new".
   */
  @Prop({ type: String, required: true })
  payloadHash!: string;
}

export const WebhookEventSchema = SchemaFactory.createForClass(WebhookEvent);

/**
 * A payment (docs/data-model.md).
 *
 * **`status` only ever moves on a verified Razorpay webhook** (CLAUDE.md rule 4). The
 * client's success callback updates the UI and nothing else. This is the single biggest
 * correctness fix over v1, where the browser told the server it had paid and the server
 * believed it.
 */
@Schema({ timestamps: true, collection: 'payments' })
export class Payment {
  @Prop({ type: String, required: true, enum: ['consultation', 'order'] })
  purpose!: 'consultation' | 'order';

  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Consultation', default: null, index: true })
  consultationId!: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'Order', default: null, index: true })
  orderId!: Types.ObjectId | null;

  /** Paise, integer (rule 5). */
  @Prop({ type: Number, required: true })
  amount!: number;

  @Prop({ type: String, required: true, default: 'INR' })
  currency!: string;

  @Prop({ type: String, required: true, unique: true, index: true })
  razorpayOrderId!: string;

  /**
   * The webhook idempotency guard. See the partial index below.
   *
   * Razorpay retries a webhook until it gets a 2xx, so "at least once" means duplicates
   * are normal traffic rather than an attack. A second `payment.captured` for the same
   * payment id collides at the index and the service treats the collision as "already
   * handled" — a database constraint rather than a read-then-write two workers can
   * interleave.
   */
  @Prop({ type: String, default: null })
  razorpayPaymentId!: string | null;

  @Prop({ type: String, default: null })
  razorpaySignature!: string | null;

  @Prop({
    type: String,
    required: true,
    enum: PAYMENT_STATUS_VALUES,
    default: 'created',
    index: true,
  })
  status!: PaymentStatus;

  @Prop({ type: String, default: null })
  method!: string | null;

  @Prop({ type: [WebhookEventSchema], default: [] })
  webhookEvents!: WebhookEvent[];
}

export const PaymentSchema = SchemaFactory.createForClass(Payment);

/**
 * **Partial, not sparse.**
 *
 * A sparse index skips *missing* fields, not fields that are present and `null` — and
 * `razorpayPaymentId` defaults to `null`, so a sparse unique index would let exactly one
 * uncaptured payment exist in the whole collection. The second patient to open a
 * checkout would fail at the database.
 *
 * `$type: 'string'` indexes only payments that have actually been captured, which is
 * what the guard is for.
 */
PaymentSchema.index(
  { razorpayPaymentId: 1 },
  { unique: true, partialFilterExpression: { razorpayPaymentId: { $type: 'string' } } },
);
