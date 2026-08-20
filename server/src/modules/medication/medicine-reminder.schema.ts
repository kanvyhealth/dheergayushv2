import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import {
  MEDICINE_REMINDER_SOURCE_VALUES,
  PRODUCT_FORM_VALUES,
  REMINDER_STATUS_VALUES,
} from '@dheergayush/contracts';
import type { MedicineReminderSource, ProductForm, ReminderStatus } from '@dheergayush/contracts';

import { DEFAULT_TIMEZONE } from '../doctors/availability';

export type MedicineReminderDocument = HydratedDocument<MedicineReminder>;

/**
 * What the patient is being reminded to take.
 *
 * **A denormalised copy, and the one kind rule 1 permits: an immutable snapshot.** The
 * source is one entry in `prescription.medicines`, and a prescription has no update path
 * anywhere in the codebase — so unlike most snapshots this one cannot drift away from its
 * source even in principle. It also keeps dose history readable after the prescription
 * behind it has been superseded by a correction.
 */
@Schema({ _id: false })
export class ReminderSnapshot {
  @Prop({ type: String, required: true })
  medicineName!: string;

  @Prop({ type: String, default: null })
  dosage!: string | null;

  /** The vehicle it is taken with — warm water, honey, ghee. */
  @Prop({ type: String, default: null })
  anupana!: string | null;

  @Prop({ type: String, enum: [...PRODUCT_FORM_VALUES, null], default: null })
  form!: ProductForm | null;
}

export const ReminderSnapshotSchema = SchemaFactory.createForClass(ReminderSnapshot);

/**
 * A patient's own reminder to take a medicine.
 *
 * **Patient-authored, and that is a product decision with a technical reason behind it.**
 * `PrescriptionMedicine.dosage` and `.timing` are free text a Vaidya types — "twice
 * daily after food" — and `durationDays` is the only machine-readable field on it.
 * Deriving a schedule would mean parsing prose with a clinical consequence when it is
 * wrong, so the patient reads their prescription and sets the times.
 *
 * It is a separate collection rather than a field on the prescription because a
 * prescription is **immutable once issued**: there is no PATCH or PUT route, and phase 7
 * asserts both answer 404.
 */
@Schema({ timestamps: true, collection: 'medicineReminders' })
export class MedicineReminder {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  patientId!: Types.ObjectId;

  /** Null for a standalone reminder — something the patient takes that we did not prescribe. */
  @Prop({ type: Types.ObjectId, ref: 'Prescription', default: null })
  prescriptionId!: Types.ObjectId | null;

  /** Index into `prescription.medicines`. Present exactly when `prescriptionId` is. */
  @Prop({ type: Number, default: null })
  medicineIndex!: number | null;

  @Prop({ type: String, required: true, enum: MEDICINE_REMINDER_SOURCE_VALUES })
  source!: MedicineReminderSource;

  @Prop({ type: ReminderSnapshotSchema, required: true })
  snapshot!: ReminderSnapshot;

  /**
   * Wall-clock `HH:mm` times, sorted and deduplicated.
   *
   * Times rather than instants because a course is anchored to a clock: the 09:00 dose is
   * 09:00 on every day of it, whatever the offset happens to be that week.
   */
  @Prop({ type: [String], required: true })
  times!: string[];

  /**
   * The clock this course is anchored to.
   *
   * Defaulted from `User.timezone` at creation and independently editable afterwards.
   * These are two different facts: the profile answers "where is this person", this
   * answers "which clock is this course on". A patient who travels for a fortnight almost
   * certainly wants a 90-day 09:00 course to stay on Indian 09:00, and shifting every
   * dose by five and a half hours because a profile field changed is the kind of surprise
   * that gets a health app deleted.
   */
  @Prop({ type: String, required: true, default: DEFAULT_TIMEZONE })
  timezone!: string;

  /** 0 = Sunday, matching `zonedNow`. Empty means every day. */
  @Prop({ type: [Number], default: [] })
  daysOfWeek!: number[];

  /** `YYYY-MM-DD` in `timezone`, inclusive. */
  @Prop({ type: String, required: true })
  startsOn!: string;

  /** `YYYY-MM-DD` inclusive, or null for a course with no end. */
  @Prop({ type: String, default: null })
  endsOn!: string | null;

  @Prop({ type: String, required: true, enum: REMINDER_STATUS_VALUES, default: 'active' })
  status!: ReminderStatus;

  /**
   * The next instant a dose falls due, in UTC — and the three fields below it are one
   * cache, written together or not at all.
   *
   * **Derived state with exactly one writer** (`RemindersService.refreshNextDue`). It is
   * a pure function of `times`, `timezone`, `daysOfWeek`, `startsOn`, `endsOn` and
   * `status`, each of which lives in exactly one place — so this is a cache, not a second
   * home for a fact, and it can always be rebuilt.
   *
   * It exists because the honest query is unindexable: "any reminder one of whose `HH:mm`
   * times is now, in that reminder's own timezone" compares against a per-document field.
   * Precomputing turns the sweeper into an indexed range scan.
   *
   * Null while paused and once the course is over. That is load-bearing: `{ $lte: date }`
   * does not match null under BSON type bracketing, so a paused reminder is excluded from
   * the sweep by construction as well as by its status.
   */
  @Prop({ type: Date, default: null })
  nextDueAt!: Date | null;

  /** The local date `nextDueAt` corresponds to. Half of the dose's dedupe key. */
  @Prop({ type: String, default: null })
  nextDueLocalDate!: string | null;

  /** The local `HH:mm` `nextDueAt` corresponds to. The other half. */
  @Prop({ type: String, default: null })
  nextDueTime!: string | null;
}

export const MedicineReminderSchema = SchemaFactory.createForClass(MedicineReminder);

/**
 * The sweeper's only query.
 *
 * Compound in this order because `status` is the equality predicate and `nextDueAt` the
 * range — equality first, range last, so the index can seek rather than scan.
 */
MedicineReminderSchema.index({ status: 1, nextDueAt: 1 });

/** The patient's own list: theirs, grouped by status, newest first. */
MedicineReminderSchema.index({ patientId: 1, status: 1, createdAt: -1 });

/**
 * One reminder per prescribed medicine per patient.
 *
 * Two would double every notification, and the patient would have no way to tell which of
 * the identical rows to stop. The service catches the duplicate-key error and returns the
 * existing reminder rather than an error — a second tap should produce the thing that
 * already exists.
 *
 * `partialFilterExpression` on `$type`, **not** `sparse`. Sparse skips a *missing* field,
 * not a `null` one, and `prescriptionId` defaults to null — so a sparse index here would
 * permit exactly one standalone reminder per patient in the whole collection, and reject
 * the second with a duplicate-key error nobody would understand. Three indexes had this
 * bug in phase 5; `prescription.schema.ts` carries the same note.
 */
MedicineReminderSchema.index(
  { patientId: 1, prescriptionId: 1, medicineIndex: 1 },
  {
    unique: true,
    partialFilterExpression: { prescriptionId: { $type: 'objectId' } },
  },
);
