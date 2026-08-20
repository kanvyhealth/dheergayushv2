import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type DoctorAvailabilityDocument = HydratedDocument<DoctorAvailability>;

/**
 * One slot, as wall-clock time in the schedule's timezone.
 *
 * Stored as `HH:mm` strings rather than minute counts because that is what the doctor
 * typed and what the UI shows; converting to an instant is the reader's job and
 * depends on the date (docs/data-model.md).
 */
@Schema({ _id: false })
export class AvailabilitySlot {
  @Prop({ type: String, required: true })
  start!: string;

  @Prop({ type: String, required: true })
  end!: string;
}

export const AvailabilitySlotSchema = SchemaFactory.createForClass(AvailabilitySlot);

@Schema({ _id: false })
export class WeeklyAvailability {
  /** 0 = Sunday, matching `Date.prototype.getDay`. */
  @Prop({ type: Number, required: true, min: 0, max: 6 })
  dayOfWeek!: number;

  @Prop({ type: [AvailabilitySlotSchema], default: [] })
  slots!: Types.DocumentArray<AvailabilitySlot>;
}

export const WeeklyAvailabilitySchema = SchemaFactory.createForClass(WeeklyAvailability);

/**
 * A single date that departs from the weekly pattern — a holiday, or a one-off clinic.
 *
 * `date` is a `YYYY-MM-DD` string, not a `Date`. A calendar day in Asia/Kolkata is not
 * an instant, and storing it as one means "2026-08-15" becomes the 14th for anyone
 * reading it in UTC.
 */
@Schema({ _id: false })
export class AvailabilityOverride {
  @Prop({ type: String, required: true })
  date!: string;

  @Prop({ type: Boolean, required: true, default: false })
  isUnavailable!: boolean;

  @Prop({ type: [AvailabilitySlotSchema], default: [] })
  slots!: Types.DocumentArray<AvailabilitySlot>;
}

export const AvailabilityOverrideSchema = SchemaFactory.createForClass(AvailabilityOverride);

@Schema({ timestamps: true, collection: 'doctorAvailability' })
export class DoctorAvailability {
  @Prop({ type: Types.ObjectId, ref: 'DoctorProfile', required: true, unique: true, index: true })
  doctorId!: Types.ObjectId;

  @Prop({ type: String, required: true, default: 'Asia/Kolkata' })
  timezone!: string;

  @Prop({ type: [WeeklyAvailabilitySchema], default: [] })
  weekly!: Types.DocumentArray<WeeklyAvailability>;

  @Prop({ type: [AvailabilityOverrideSchema], default: [] })
  overrides!: Types.DocumentArray<AvailabilityOverride>;
}

export const DoctorAvailabilitySchema = SchemaFactory.createForClass(DoctorAvailability);
