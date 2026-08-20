import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { FOLLOW_UP_PLAN_STATUS_VALUES, SHARED_CONSTANTS } from '@dheergayush/contracts';
import type { FollowUpPlanStatus } from '@dheergayush/contracts';

export type FollowUpPlanDocument = HydratedDocument<FollowUpPlan>;

/**
 * Free follow-up calls, granted when a consultation completes.
 *
 * `usedFreeCalls` is incremented **inside the same transaction** that creates the
 * follow-up consultation (docs/data-model.md). Never optimistically, never from the
 * client, and never as a separate write afterwards — two simultaneous bookings with one
 * call remaining is a real race, and it is one of the six failure modes CLAUDE.md names.
 * The guard is a conditional update (`usedFreeCalls < totalFreeCalls`) whose match count
 * decides the winner, so the database arbitrates rather than the application.
 */
@Schema({ timestamps: true, collection: 'followUpPlans' })
export class FollowUpPlan {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  patientId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'DoctorProfile', required: true, index: true })
  doctorId!: Types.ObjectId;

  /** Unique: one completed consultation grants exactly one plan. */
  @Prop({ type: Types.ObjectId, ref: 'Consultation', required: true, unique: true })
  sourceConsultationId!: Types.ObjectId;

  @Prop({ type: Number, required: true, default: SHARED_CONSTANTS.FOLLOW_UP_FREE_CALLS })
  totalFreeCalls!: number;

  @Prop({ type: Number, required: true, default: 0 })
  usedFreeCalls!: number;

  /** `sourceConsultation.endedAt + FOLLOW_UP_PLAN_DAYS`. */
  @Prop({ type: Date, required: true, index: true })
  expiresAt!: Date;

  /**
   * A cache of "can this still be used", maintained for listing and for the patient's
   * screen. The **authority** is `usedFreeCalls < totalFreeCalls && expiresAt > now`,
   * evaluated in the booking query itself — a status field alone would let a plan that
   * expired thirty seconds ago still be spent.
   */
  @Prop({
    type: String,
    required: true,
    enum: FOLLOW_UP_PLAN_STATUS_VALUES,
    default: 'active',
    index: true,
  })
  status!: FollowUpPlanStatus;
}

export const FollowUpPlanSchema = SchemaFactory.createForClass(FollowUpPlan);

FollowUpPlanSchema.index({ patientId: 1, doctorId: 1, status: 1 });
