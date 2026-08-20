import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type MedicalReportDocument = HydratedDocument<MedicalReport>;

/**
 * A file a patient attached to their care (docs/data-model.md, `medicalReports`).
 *
 * **`objectKey`, not a URL.** The data model says `fileUrl`, and storing a URL would
 * be wrong in two ways: a signed URL expires, so the stored value rots; and an
 * unsigned one is a permanent public link to somebody's blood report sitting in a
 * database row. The key is the durable identifier, and a short-TTL URL is minted per
 * request after the caller has been checked. See `ReportsService.toDto`.
 *
 * Access is enforced in the service, never here: a patient owns their reports, and a
 * doctor may read only reports attached to a consultation they are a party to.
 */
@Schema({ timestamps: true, collection: 'medicalReports' })
export class MedicalReport {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  patientId!: Types.ObjectId;

  /** null means the patient uploaded it to their record, not to a specific call. */
  @Prop({ type: Types.ObjectId, ref: 'Consultation', default: null, index: true })
  consultationId!: Types.ObjectId | null;

  /**
   * The storage key. Unique, so the same uploaded object cannot be adopted twice —
   * once by the patient and again by anybody who learned the key.
   */
  @Prop({ type: String, required: true, unique: true })
  objectKey!: string;

  /** As the patient named it. Shown to the doctor; never used to build a path. */
  @Prop({ type: String, required: true })
  fileName!: string;

  /** What the bytes actually are, from `sniffMime` — not what the uploader claimed. */
  @Prop({ type: String, required: true })
  mimeType!: string;

  /** Read back from storage, not from the request. */
  @Prop({ type: Number, required: true })
  sizeBytes!: number;

  /**
   * Who put it there. Normally the patient; a doctor may attach a report on their
   * behalf, and a records request has to be able to say which.
   */
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  uploadedBy!: Types.ObjectId;
}

export const MedicalReportSchema = SchemaFactory.createForClass(MedicalReport);

/** The patient portal's list, newest first. */
MedicalReportSchema.index({ patientId: 1, createdAt: -1 });

/**
 * The in-call viewer's query, and the "at most 5 per consultation" count.
 *
 * Not `unique` — several reports share a consultation, which is the whole point.
 */
MedicalReportSchema.index({ consultationId: 1, createdAt: 1 });
