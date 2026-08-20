import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type DoctorProfileDocument = HydratedDocument<DoctorProfile>;

/**
 * One verification document — a degree certificate, a council registration, an
 * identity paper.
 *
 * **Object keys, never URLs**, matching every other file reference in this codebase
 * (`uploadedObjectKey`, `pdfObjectKey`, `products.images`). The bucket is private, so a
 * stored URL would either not work or would mean making it public; reads mint a
 * short-TTL signed URL per request, after the caller has been checked.
 *
 * This used to be `documents: string[]` — declared in phase 4 and **written by nothing
 * and read by nothing** for eight phases. An admin was verifying AYUSH registration
 * numbers with no evidence attached to look at.
 */
@Schema({ _id: false })
export class DoctorDocument {
  @Prop({ type: String, required: true })
  objectKey!: string;

  @Prop({ type: String, required: true })
  fileName!: string;

  @Prop({ type: String, required: true })
  mimeType!: string;

  @Prop({ type: Number, required: true })
  sizeBytes!: number;

  /** What the practitioner says it is — "BAMS degree", "council registration". */
  @Prop({ type: String, default: null })
  label!: string | null;

  @Prop({ type: Date, required: true, default: () => new Date() })
  uploadedAt!: Date;
}

export const DoctorDocumentSchema = SchemaFactory.createForClass(DoctorDocument);

@Schema({ _id: false })
export class DoctorVerification {
  @Prop({
    type: String,
    required: true,
    enum: ['pending', 'verified', 'rejected'],
    default: 'pending',
  })
  status!: 'pending' | 'verified' | 'rejected';

  @Prop({ type: [DoctorDocumentSchema], default: [] })
  documents!: DoctorDocument[];

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  reviewedBy!: Types.ObjectId | null;

  @Prop({ type: String, default: null })
  note!: string | null;
}

export const DoctorVerificationSchema = SchemaFactory.createForClass(DoctorVerification);

@Schema({ _id: false })
export class DoctorRating {
  @Prop({ type: Number, required: true, default: 0 })
  average!: number;

  @Prop({ type: Number, required: true, default: 0 })
  count!: number;
}

export const DoctorRatingSchema = SchemaFactory.createForClass(DoctorRating);

/*
  `PendingFeeChange` used to live here.

  It was the platform's first approval workflow and it worked, but it only ever covered
  one field. A practitioner could change their specialisations, their qualifications or
  their photo and have it reach patients unreviewed, while a ₹50 fee rise waited for an
  admin — which is backwards, since a qualification is a claim about competence and a
  fee is a number.

  It is now one case of `doctorProfileChanges`, so there is a single mechanism for
  everything a patient uses to choose a Vaidya. Keeping both would have meant two homes
  for "what is this practitioner asking to change", which is the shape of denormalisation
  rule 1 exists to prevent.
*/

/**
 * A practitioner's profile (docs/data-model.md, `doctorProfiles`).
 *
 * Phase 4 owns this collection and builds search, availability and presence on it.
 * Phase 3 creates it early for one reason: a doctor session is only valid once
 * `verification.status === 'verified'`, and auth has to be able to ask. Cross-module
 * reads go through `DoctorsService`, never by importing this model elsewhere.
 */
@Schema({ timestamps: true, collection: 'doctorProfiles' })
export class DoctorProfile {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, unique: true, index: true })
  userId!: Types.ObjectId;

  /** AYUSH council registration number. Printed on every prescription. */
  @Prop({ type: String, required: true, unique: true })
  registrationNumber!: string;

  /**
   * The council the registration was issued by.
   *
   * Optional, and it is worth saying why given the number above is not. The council is
   * shown on the practice page and the public profile, but it is **not** on the
   * prescription — `prescriptions.snapshot` carries the doctor's name, qualifications
   * and registration number, which is what the Telemedicine Practice Guidelines 2020
   * require to be printed. Nothing breaks when it is blank, so requiring it would only
   * mean forcing it into every registration form that collects a licence number.
   */
  @Prop({ type: String, default: '' })
  registrationCouncil!: string;

  @Prop({ type: [String], default: [] })
  qualifications!: string[];

  @Prop({ type: [String], default: [], index: true })
  specialisations!: string[];

  @Prop({ type: [String], default: [], index: true })
  languages!: string[];

  @Prop({ type: Number, required: true, default: 0 })
  experienceYears!: number;

  @Prop({ type: String, default: '' })
  bio!: string;

  /**
   * Storage key for the practitioner's photo, not a URL.
   *
   * Renamed from `photoUrl`, which was declared in phase 4 and — like
   * `verification.documents` — never written and never rendered. The DTO still exposes
   * a `photoUrl`, but it is a short-TTL signed URL minted per request, because the
   * bucket holding it also holds medical reports and is private.
   */
  @Prop({ type: String, default: null })
  photoObjectKey!: string | null;

  /** Length of one consultation slot, in minutes. */
  @Prop({ type: Number, default: 60, min: 5, max: 240 })
  slotMinutes!: number;

  @Prop({ type: String, default: '', index: true })
  city!: string;

  @Prop({ type: String, default: '', index: true })
  state!: string;

  /** Paise, integer. No floats in the money path (CLAUDE.md rule 5). */
  @Prop({ type: Number, required: true })
  consultationFee!: number;

  @Prop({ type: DoctorVerificationSchema, default: () => ({ status: 'pending' }) })
  verification!: DoctorVerification;

  @Prop({ type: DoctorRatingSchema, default: () => ({ average: 0, count: 0 }) })
  rating!: DoctorRating;

  @Prop({ type: Boolean, default: true })
  isAcceptingPatients!: boolean;
}

export const DoctorProfileSchema = SchemaFactory.createForClass(DoctorProfile);

DoctorProfileSchema.index({ 'verification.status': 1, isAcceptingPatients: 1 });
