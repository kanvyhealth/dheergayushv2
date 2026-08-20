import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type ReviewDocument = HydratedDocument<Review>;

/**
 * A patient's review of a completed consultation (phase 10, task 6).
 *
 * Keyed on the **consultation**, not the doctor. That is what makes "one review per
 * completed consultation" enforceable by an index rather than by a count query, and it
 * means a patient who sees the same Vaidya monthly can review each visit — which is more
 * useful to the next patient than one review they can edit forever.
 */
@Schema({ timestamps: true, collection: 'reviews' })
export class Review {
  @Prop({ type: Types.ObjectId, ref: 'Consultation', required: true })
  consultationId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'DoctorProfile', required: true })
  doctorId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  patientId!: Types.ObjectId;

  @Prop({ type: Number, required: true, min: 1, max: 5 })
  rating!: number;

  @Prop({ type: String, default: null, maxlength: 2000 })
  text!: string | null;

  /**
   * **Nothing is visible until a human approves it.**
   *
   * A review of a doctor is published free text about a named, licensed medical
   * practitioner. Publishing first and moderating later means the window in which a
   * defamatory or PII-laden review is live is however long it takes somebody to notice.
   */
  @Prop({
    type: String,
    required: true,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending',
  })
  status!: 'pending' | 'approved' | 'rejected';

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  moderatedBy!: Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  moderatedAt!: Date | null;

  /** The moderator's note. Internal — never returned to the patient or the doctor. */
  @Prop({ type: String, default: null })
  moderationNote!: string | null;
}

export const ReviewSchema = SchemaFactory.createForClass(Review);

/**
 * One review per consultation.
 *
 * Unique and **not** partial: unlike the erasure request, there is no legitimate second
 * review of the same visit. A rejected review is not an invitation to submit another —
 * that would be a way to keep resubmitting until a moderator gives up.
 *
 * Named explicitly, so a later `@Prop({ index: true })` on `consultationId` cannot
 * collide with it and silently leave the constraint unbuilt. That mistake has now been
 * made twice in this codebase.
 */
ReviewSchema.index({ consultationId: 1 }, { unique: true, name: 'one_review_per_consultation' });

/** The public listing: approved reviews for one doctor, newest first. */
ReviewSchema.index({ doctorId: 1, status: 1, createdAt: -1 }, { name: 'reviews_by_doctor' });

/** The moderation queue. */
ReviewSchema.index({ status: 1, createdAt: 1 }, { name: 'reviews_by_status' });
