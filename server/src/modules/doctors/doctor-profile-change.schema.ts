import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { DOCTOR_PROFILE_CHANGE_STATUS_VALUES } from '@dheergayush/contracts';
import type { DoctorProfileChangeStatus } from '@dheergayush/contracts';

import { DoctorDocument, DoctorDocumentSchema } from './doctor-profile.schema';

export type DoctorProfileChangeDocument = HydratedDocument<DoctorProfileChange>;

/**
 * The reviewable half of a practitioner's profile.
 *
 * Every field is optional and stored as a plain subdocument rather than a typed one per
 * field, because the same shape carries two different things: what is being asked for,
 * and what is currently approved. An admin comparing them sees a field-by-field diff
 * instead of two whole profiles, which is the difference between reviewing a change and
 * hunting for one.
 *
 * **Absent and empty mean different things here, and every array carries
 * `default: undefined` to keep them apart.**
 *
 * Mongoose defaults an array path to `[]` whether or not the caller supplied one. Left
 * alone, a request to change *only the fee* is stored with `qualifications: []` and
 * `documents: []` beside it — and approval, which applies every field that is not
 * `undefined`, then wipes both. That is not a hypothetical: it happened here, and it
 * erased `['BAMS', 'MD (Ayu)']` from a profile whose qualifications are printed on
 * every prescription that practitioner issues, under the Telemedicine Practice
 * Guidelines. An empty array is still a legitimate *request* — a Vaidya may genuinely
 * be clearing a list — which is exactly why it must not be manufactured.
 */
@Schema({ _id: false })
export class DoctorProfileChangeFields {
  @Prop({ type: String })
  name?: string;

  @Prop({ type: [String], default: undefined })
  specialisations?: string[];

  @Prop({ type: [String], default: undefined })
  qualifications?: string[];

  @Prop({ type: String })
  registrationNumber?: string;

  @Prop({ type: String })
  registrationCouncil?: string;

  @Prop({ type: String })
  city?: string;

  @Prop({ type: String })
  state?: string;

  @Prop({ type: Number })
  experienceYears?: number;

  /** Paise, integer (rule 5). The fee a patient will be charged once approved. */
  @Prop({ type: Number })
  consultationFee?: number;

  @Prop({ type: String })
  photoObjectKey?: string;

  @Prop({ type: [DoctorDocumentSchema], default: undefined })
  documents?: DoctorDocument[];
}

export const DoctorProfileChangeFieldsSchema =
  SchemaFactory.createForClass(DoctorProfileChangeFields);

/**
 * A practitioner's request to change what patients see about them.
 *
 * **The approved profile is never touched until an admin says so.** That is the whole
 * feature: a Vaidya cannot change their specialisation, their registration number or
 * their fee and have it reach a patient unreviewed. A patient who chose a practitioner
 * for panchakarma, or agreed to ₹499, gets what they chose until somebody checks.
 *
 * A draft/pending record rather than a `pendingX` field per attribute — the shape the
 * retired `pendingFeeChange` had. One collection scales to any number of reviewable
 * fields, keeps the review history, and gives the admin screen something to page
 * through.
 */
@Schema({ timestamps: true, collection: 'doctorProfileChanges' })
export class DoctorProfileChange {
  @Prop({ type: Types.ObjectId, ref: 'DoctorProfile', required: true, index: true })
  doctorId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  submittedByUserId!: Types.ObjectId;

  @Prop({
    type: String,
    required: true,
    enum: DOCTOR_PROFILE_CHANGE_STATUS_VALUES,
    default: 'pending',
    index: true,
  })
  status!: DoctorProfileChangeStatus;

  @Prop({ type: DoctorProfileChangeFieldsSchema, required: true })
  requested!: DoctorProfileChangeFields;

  /**
   * The approved values **as they were when this was submitted**.
   *
   * Frozen rather than read live at review time, so the diff an admin approves is the
   * diff the practitioner saw. Without it, a change approved a week later would be
   * compared against whatever the profile says today — which, if another change landed
   * in between, is not what either party was looking at.
   */
  @Prop({ type: DoctorProfileChangeFieldsSchema, required: true })
  current!: DoctorProfileChangeFields;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  reviewedByUserId!: Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  reviewedAt!: Date | null;

  /**
   * Why it was rejected.
   *
   * Kept on a rejected request rather than discarded, because the practitioner has to
   * be able to read it, fix what was wrong, and submit again. "Rejected" with no reason
   * is a dead end that ends in a support call.
   */
  @Prop({ type: String, default: null })
  reviewerNote!: string | null;
}

export const DoctorProfileChangeSchema =
  SchemaFactory.createForClass(DoctorProfileChange);

DoctorProfileChangeSchema.index(
  { status: 1, createdAt: -1 },
  { name: 'profile_change_queue' },
);

/**
 * **One open request per practitioner**, guarded by the database.
 *
 * Partial on `status: 'pending'` — an equality match, which is what
 * `partialFilterExpression` supports. Two submissions racing each other would otherwise
 * both pass an application-level "is one already open?" check and leave an admin
 * looking at two conflicting requests with no way to know which the practitioner meant.
 *
 * Partial rather than sparse for the standing reason in this codebase: sparse skips
 * *missing* fields, and `status` is always present.
 */
DoctorProfileChangeSchema.index(
  { doctorId: 1 },
  {
    unique: true,
    name: 'profile_change_one_pending',
    partialFilterExpression: { status: 'pending' },
  },
);
