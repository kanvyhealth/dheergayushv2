import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import {
  CONSULTATION_FAILURE_REASON_VALUES,
  CONSULTATION_STATUS_VALUES,
  CONSULTATION_TYPE_VALUES,
} from '@dheergayush/contracts';
import type {
  CancelledBy,
  ConsultationFailureReason,
  ConsultationStatus,
  ConsultationType,
} from '@dheergayush/contracts';

export type ConsultationDocument = HydratedDocument<Consultation>;

@Schema({ _id: false })
export class ConsultationTimestamps {
  @Prop({ type: Date, default: null })
  ringingAt!: Date | null;

  @Prop({ type: Date, default: null })
  acceptedAt!: Date | null;

  @Prop({ type: Date, default: null })
  joinedAt!: Date | null;

  @Prop({ type: Date, default: null })
  endedAt!: Date | null;
}

export const ConsultationTimestampsSchema =
  SchemaFactory.createForClass(ConsultationTimestamps);

@Schema({ _id: false })
export class ConsultationParticipants {
  @Prop({ type: Date, default: null })
  patientJoinedAt!: Date | null;

  @Prop({ type: Date, default: null })
  doctorJoinedAt!: Date | null;

  @Prop({ type: Date, default: null })
  patientLeftAt!: Date | null;

  @Prop({ type: Date, default: null })
  doctorLeftAt!: Date | null;

  /**
   * The most recent call heartbeat from each side.
   *
   * Distinct from `...LeftAt`, and the distinction is the whole of phase 6 task 10: a
   * participant who *left* said so, and a participant who has merely stopped beating
   * might be in a lift. Only the first is a decision; the second is a network.
   */
  @Prop({ type: Date, default: null })
  patientLastSeenAt!: Date | null;

  @Prop({ type: Date, default: null })
  doctorLastSeenAt!: Date | null;
}

export const ConsultationParticipantsSchema =
  SchemaFactory.createForClass(ConsultationParticipants);

/**
 * Written once, at creation, and never touched again.
 *
 * **The only denormalisation this codebase permits**, and it is permitted because it is
 * not a copy of mutable state — it is a record of what was true when the patient agreed
 * to it. A doctor raising their fee next month must not rewrite what somebody paid in
 * March, and a name correction must not rewrite the registration number printed on a
 * prescription. Reading the live `doctorProfiles` row for a historical consultation
 * would be the bug, not the fix.
 */
@Schema({ _id: false })
export class ConsultationSnapshot {
  @Prop({ type: String, required: true })
  doctorName!: string;

  @Prop({ type: String, required: true })
  doctorRegNo!: string;

  /** Paise, integer. No floats in the money path (CLAUDE.md rule 5). */
  @Prop({ type: Number, required: true })
  fee!: number;
}

export const ConsultationSnapshotSchema = SchemaFactory.createForClass(ConsultationSnapshot);

/**
 * What the platform's cut was when this consultation completed.
 *
 * Written once, inside the `completed` transition, and never touched again — the same
 * immutable-snapshot reasoning as `snapshot` above, applied to the other half of the
 * money. An admin who raises the commission next month must not restate what a
 * practitioner earned last month, and reading the live `settings` row when rendering a
 * historical earnings line would do exactly that.
 *
 * **Only the rate is stored.** Gross is `snapshot.fee`, and commission and net are a
 * pure function of the two (`payments/commission.ts`). Storing all four would put one
 * fact in two places and invite them to disagree; storing the rate is the minimum that
 * cannot be recovered later.
 *
 * `null` is meaningful and load-bearing: it marks a consultation that earns nothing —
 * a free follow-up, or anything that never reached `completed`. The earnings
 * aggregation matches on `settlement != null` rather than re-deriving eligibility from
 * `status` and `type`, so "does this earn" has one answer written at one moment.
 */
@Schema({ _id: false })
export class ConsultationSettlement {
  /** Basis points. 1500 = 15%. Integer, like everything else on the money path. */
  @Prop({ type: Number, required: true, min: 0, max: 10_000 })
  commissionBps!: number;

  @Prop({ type: Date, required: true })
  settledAt!: Date;
}

export const ConsultationSettlementSchema =
  SchemaFactory.createForClass(ConsultationSettlement);

/**
 * The single source of truth for consultation state (docs/data-model.md).
 *
 * There is no `appointments` collection and no `active_calls` collection. v1 had both,
 * plus this one, and the three disagreed. If a later phase seems to need a second place
 * to record "is this call happening", it needs a field here instead.
 */
@Schema({ timestamps: true, collection: 'consultations' })
export class Consultation {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  patientId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'DoctorProfile', required: true, index: true })
  doctorId!: Types.ObjectId;

  @Prop({ type: String, required: true, enum: CONSULTATION_TYPE_VALUES })
  type!: ConsultationType;

  @Prop({
    type: String,
    required: true,
    enum: CONSULTATION_STATUS_VALUES,
    default: 'created',
    index: true,
  })
  status!: ConsultationStatus;

  /** `room_cons_{id}`, from the shared contract constant. Also the Agora channel. */
  @Prop({ type: String, required: true, unique: true })
  roomId!: string;

  @Prop({ type: Types.ObjectId, ref: 'Payment', default: null })
  paymentId!: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'FollowUpPlan', default: null, index: true })
  followUpPlanId!: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'Refund', default: null })
  refundId!: Types.ObjectId | null;

  /** Clinical free text. Redacted from every log line (CLAUDE.md rule 8). */
  @Prop({ type: String, default: '' })
  symptoms!: string;

  @Prop({ type: [Types.ObjectId], default: [] })
  reportIds!: Types.ObjectId[];

  /** null means on-demand — the overwhelming majority. */
  @Prop({ type: Date, default: null })
  scheduledAt!: Date | null;

  @Prop({ type: ConsultationTimestampsSchema, default: () => ({}) })
  timestamps!: ConsultationTimestamps;

  @Prop({ type: ConsultationParticipantsSchema, default: () => ({}) })
  participants!: ConsultationParticipants;

  @Prop({ type: String, enum: [...CONSULTATION_FAILURE_REASON_VALUES, null], default: null })
  failureReason!: ConsultationFailureReason | null;

  @Prop({ type: String, enum: ['patient', 'doctor', 'system', null], default: null })
  cancelledBy!: CancelledBy | null;

  @Prop({ type: ConsultationSnapshotSchema, required: true })
  snapshot!: ConsultationSnapshot;

  /** Written once at completion. Null means this consultation earns nothing. */
  @Prop({ type: ConsultationSettlementSchema, default: null })
  settlement!: ConsultationSettlement | null;
}

export const ConsultationSchema = SchemaFactory.createForClass(Consultation);

ConsultationSchema.index({ doctorId: 1, status: 1, createdAt: -1 });
ConsultationSchema.index({ patientId: 1, createdAt: -1 });

/**
 * The timeout sweeper's index.
 *
 * It runs every few seconds looking for rings that have outlived
 * `CONSULTATION_TIMEOUT_MS`. Without this it is a collection scan on the busiest
 * collection in the system, every few seconds, forever.
 */
ConsultationSchema.index({ status: 1, 'timestamps.ringingAt': 1 });

/**
 * The call sweeper's index (phase 6).
 *
 * It looks for `in_call` consultations whose last heartbeat is older than
 * `CALL_GRACE_MS`. Same reasoning as the ring index above: a scan of the busiest
 * collection every few seconds is not a background job, it is a load generator.
 */
ConsultationSchema.index({ status: 1, 'timestamps.joinedAt': 1 });
