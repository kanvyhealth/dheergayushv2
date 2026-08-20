import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { PAYOUT_METHOD_VALUES, PAYOUT_STATUS_VALUES } from '@dheergayush/contracts';
import type { PayoutMethod, PayoutStatus } from '@dheergayush/contracts';

export type DoctorPayoutDocument = HydratedDocument<DoctorPayout>;

/**
 * A batch of a practitioner's earnings, and the record of it being settled.
 *
 * **This does not move money.** The patient pays the company; the company pays the
 * practitioner by bank transfer or UPI, outside this platform. A row here says which
 * consultations that transfer covered and what state the transfer is in. Building it
 * the other way round — the platform initiating transfers — was explicitly out of
 * scope, and the shape of this collection is what keeps that true: there is no
 * gateway client anywhere near it.
 *
 * The totals are **snapshotted at creation** rather than recomputed on read. A payout
 * is a statement about a moment: it has to reconcile against a bank transfer that
 * already happened, and a figure that drifts because a consultation was later refunded
 * is a figure that no longer matches the money that left the account.
 */
@Schema({ timestamps: true, collection: 'doctorPayouts' })
export class DoctorPayout {
  @Prop({ type: Types.ObjectId, ref: 'DoctorProfile', required: true, index: true })
  doctorId!: Types.ObjectId;

  @Prop({ type: Date, required: true })
  periodFrom!: Date;

  @Prop({ type: Date, required: true })
  periodTo!: Date;

  /**
   * Exactly which consultations this batch settles.
   *
   * The list, not a count. "Which ones" is the question somebody asks six months later
   * when a practitioner says a consultation was never paid for, and a count cannot
   * answer it. It is also what the unique index below operates on.
   */
  @Prop({ type: [Types.ObjectId], default: [] })
  consultationIds!: Types.ObjectId[];

  /**
   * Where the ids go when a batch is cancelled.
   *
   * Cancelling has to release those consultations so they can be paid in a later
   * batch, and the unique index below is what stops them being in two live batches at
   * once — so they cannot simply stay in `consultationIds`. Moving rather than
   * deleting keeps the answer to "what did that voided batch cover", which is the
   * question somebody asks when they are trying to work out why a practitioner was
   * paid late.
   */
  @Prop({ type: [Types.ObjectId], default: [] })
  voidedConsultationIds!: Types.ObjectId[];

  /** Paise. Snapshotted at creation — see the class comment. */
  @Prop({ type: Number, required: true })
  gross!: number;

  @Prop({ type: Number, required: true })
  commission!: number;

  @Prop({ type: Number, required: true })
  net!: number;

  /**
   * The rate the batch was computed at, for display.
   *
   * A batch can span a rate change, in which case its lines carry different rates and
   * this is the one that applied to most of them. The authoritative per-consultation
   * rate is on `consultations.settlement`; this is a label, and the totals above are
   * summed from the lines rather than derived from this.
   */
  @Prop({ type: Number, required: true })
  commissionBps!: number;

  @Prop({
    type: String,
    required: true,
    enum: PAYOUT_STATUS_VALUES,
    default: 'pending',
    index: true,
  })
  status!: PayoutStatus;

  @Prop({ type: String, enum: [...PAYOUT_METHOD_VALUES, null], default: null })
  method!: PayoutMethod | null;

  /** The bank's UTR, the UPI reference, the cheque number. Free text on purpose. */
  @Prop({ type: String, default: null })
  reference!: string | null;

  @Prop({ type: String, default: null })
  notes!: string | null;

  /**
   * Set by the server when the status becomes `paid`, never accepted from a request.
   *
   * A payout date typed by hand drifts from the transfer it records, and the drift is
   * invisible — nothing else in the system knows when the money actually moved.
   */
  @Prop({ type: Date, default: null })
  paidAt!: Date | null;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  createdByUserId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  updatedByUserId!: Types.ObjectId | null;
}

export const DoctorPayoutSchema = SchemaFactory.createForClass(DoctorPayout);

DoctorPayoutSchema.index({ doctorId: 1, createdAt: -1 }, { name: 'payout_by_doctor' });
DoctorPayoutSchema.index({ status: 1, createdAt: -1 }, { name: 'payout_by_status' });

/**
 * **One consultation, one payout — enforced by the database.**
 *
 * A unique index on an array field is *multikey*: MongoDB indexes every element, and
 * uniqueness applies across documents. Two payout batches cannot contain the same
 * consultation id, and a single batch cannot list one twice.
 *
 * This is the guard, and it is an index rather than a check for the same reason refunds
 * are (CLAUDE.md rule 6). Two admins creating overlapping batches in the same second
 * both query "which consultations are unpaid", both get the same answer, and both
 * insert. An application-level check cannot see the other transaction; the index can,
 * and the loser is caught and reported as a conflict. Paying a practitioner twice for
 * one consultation is real money, discovered at reconciliation.
 *
 * Named explicitly, because an unnamed hand-declared index can collide with the
 * `field_1` that `@Prop({ index: true })` builds — and that collision surfaces at
 * `syncIndexes()`, which is deploy time rather than boot time.
 */
/*
  **Partial on `consultationIds.0`, and that qualifier is load-bearing.**

  A unique multikey index treats an *empty* array as a single missing key, so two
  documents with `consultationIds: []` collide with each other — which would mean the
  platform could hold exactly one cancelled payout, ever. The same class of mistake as
  `unique + sparse` on a nullable field, which this codebase has been bitten by three
  times (build/PROGRESS.md, note 11).

  `{ 'consultationIds.0': { $exists: true } }` indexes only batches that actually list
  a consultation. A cancelled batch, whose ids have moved to `voidedConsultationIds`,
  drops out of the index entirely and releases them.
*/
DoctorPayoutSchema.index(
  { consultationIds: 1 },
  {
    unique: true,
    name: 'payout_consultation_unique',
    partialFilterExpression: { 'consultationIds.0': { $exists: true } },
  },
);
