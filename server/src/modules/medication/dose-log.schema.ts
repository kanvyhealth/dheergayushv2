import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { DOSE_STATUS_VALUES } from '@dheergayush/contracts';
import type { DoseStatus } from '@dheergayush/contracts';

export type DoseLogDocument = HydratedDocument<DoseLog>;

/**
 * One dose, and what became of it.
 *
 * Rows are created by the sweeper at the moment a dose falls due, not lazily when the
 * patient taps. That is what makes `missed` representable at all: a dose nobody ever
 * touched has to exist as a row before it can be counted against an adherence figure, and
 * a log that only records taps can only ever say how many were taken, never how many
 * were owed.
 */
@Schema({ timestamps: true, collection: 'doseLogs' })
export class DoseLog {
  @Prop({ type: Types.ObjectId, ref: 'MedicineReminder', required: true, index: true })
  reminderId!: Types.ObjectId;

  /**
   * Denormalised from the reminder so the patient's own queries — "my doses", "my
   * adherence" — and the DPDP erasure never have to join. The owner of a dose cannot
   * change, so this is an immutable key rather than duplicated mutable state.
   */
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  patientId!: Types.ObjectId;

  /** The UTC instant this dose fell due. */
  @Prop({ type: Date, required: true })
  dueAt!: Date;

  /** `YYYY-MM-DD` in `timezone`. Half of `dedupeKey`. */
  @Prop({ type: String, required: true })
  localDate!: string;

  /** `HH:mm` in `timezone`. The other half. */
  @Prop({ type: String, required: true })
  localTime!: string;

  /** Snapshot of the zone in force when this dose fired, so history reads correctly. */
  @Prop({ type: String, required: true })
  timezone!: string;

  @Prop({ type: String, required: true, enum: DOSE_STATUS_VALUES, default: 'pending' })
  status!: DoseStatus;

  /** When the patient tapped. Null while pending, and for a dose marked missed by the system. */
  @Prop({ type: Date, default: null })
  actedAt!: Date | null;

  /**
   * `dose:{reminderId}:{localDate}:{localTime}`.
   *
   * **Local date and time, never the UTC instant.** A DST shift or a timezone edit
   * changes the instant a dose falls due without changing which dose it is; keying on the
   * instant would mint two keys for one dose and send the reminder twice. It is also
   * legible in a log line, which the instant is not.
   */
  @Prop({ type: String, required: true })
  dedupeKey!: string;

  /**
   * Snapshotted from the reminder, so a stopped reminder still leaves readable history —
   * "you took something four times last week" is not a health record.
   */
  @Prop({ type: String, required: true })
  medicineName!: string;
}

export const DoseLogSchema = SchemaFactory.createForClass(DoseLog);

/**
 * **The whole idempotency guarantee of the sweeper, and it is an index rather than a
 * check.**
 *
 * Two API instances sweeping in the same millisecond, a restart mid-run, or a retried
 * tick all collide here and produce one dose. An application-level "have I created this
 * already?" is the version two processes can both answer "no" to at the same instant, and
 * a patient pinged four times for one dose is how people turn notifications off for good.
 *
 * `partialFilterExpression` on `$type` rather than `sparse`, matching the idiom in
 * `notification.schema.ts` — and there is deliberately **no** second unique index on
 * `{ reminderId, dueAt }`. One invariant, one index; two would be two things to keep in
 * agreement.
 */
DoseLogSchema.index(
  { dedupeKey: 1 },
  {
    unique: true,
    partialFilterExpression: { dedupeKey: { $type: 'string' } },
  },
);

/** The adherence aggregate and the "due today" list. */
DoseLogSchema.index({ patientId: 1, dueAt: -1 });

/** The miss pass. Equality then range, so it seeks. */
DoseLogSchema.index({ status: 1, dueAt: 1 });

/** Per-reminder history, and the erasure delete. */
DoseLogSchema.index({ reminderId: 1, dueAt: -1 });
