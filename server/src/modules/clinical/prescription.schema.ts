import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { PRESCRIPTION_KIND_VALUES, PRODUCT_FORM_VALUES } from '@dheergayush/contracts';
import type { PrescriptionKind, ProductForm } from '@dheergayush/contracts';

export type PrescriptionDocument = HydratedDocument<Prescription>;

@Schema({ _id: false })
export class PrescriptionMedicine {
  /**
   * null means the medicine is not in our catalogue.
   *
   * That is a normal, expected case, not a gap to be filled later: a Vaidya prescribes
   * what the patient needs, and a platform that could only prescribe what it sells
   * would be a shop with a doctor attached. `to-cart` picks up the ones with an id and
   * ignores the rest.
   */
  @Prop({ type: Types.ObjectId, ref: 'Product', default: null })
  productId!: Types.ObjectId | null;

  @Prop({ type: String, required: true })
  name!: string;

  @Prop({ type: String, enum: [...PRODUCT_FORM_VALUES, null], default: null })
  form!: ProductForm | null;

  @Prop({ type: String, required: true })
  dosage!: string;

  /** The vehicle it is taken with — warm water, honey, ghee. Ayurveda-specific. */
  @Prop({ type: String, default: null })
  anupana!: string | null;

  @Prop({ type: String, required: true })
  timing!: string;

  @Prop({ type: Number, required: true })
  durationDays!: number;

  @Prop({ type: String, default: null })
  instructions!: string | null;

  /**
   * How many packs to dispense.
   *
   * **Chosen by the practitioner, never derived.** `dosage` and `timing` are free text
   * a Vaidya types — "1 tsp twice daily after food" — and parsing prose that has a
   * clinical consequence when it is read wrong is not something this platform does.
   * That is the same reasoning that keeps medicine reminders patient-authored rather
   * than generated from a prescription.
   *
   * Null on prescriptions issued before this field existed, and read as 1. A
   * prescription is immutable, so old documents keep their null rather than being
   * back-filled with a number nobody prescribed.
   */
  @Prop({ type: Number, default: null, min: 1, max: 99 })
  quantity!: number | null;
}

export const PrescriptionMedicineSchema = SchemaFactory.createForClass(PrescriptionMedicine);

/**
 * Written once, at issue.
 *
 * The same reasoning as the consultation's fee snapshot, with more at stake. A
 * prescription is a legal document under the Telemedicine Practice Guidelines 2020 and
 * it is handed to a pharmacist. If a Vaidya corrects the spelling of their name next
 * year, the prescription issued today must still read as it did today — reading the
 * live `doctorProfiles` row would silently rewrite history on every render.
 */
@Schema({ _id: false })
export class PrescriptionSnapshot {
  @Prop({ type: String, required: true })
  doctorName!: string;

  @Prop({ type: [String], default: [] })
  qualifications!: string[];

  /** Must appear on the prescription. Non-negotiable, and it is why this is snapshotted. */
  @Prop({ type: String, required: true })
  registrationNumber!: string;

  @Prop({ type: Date, required: true })
  issuedAt!: Date;
}

export const PrescriptionSnapshotSchema = SchemaFactory.createForClass(PrescriptionSnapshot);

/**
 * A prescription. **Immutable once issued.**
 *
 * There is no update path anywhere in the codebase — no `PATCH`, no `save()` after
 * creation, no `findOneAndUpdate`. A correction is a *new* prescription whose
 * `supersedesId` points at the one it replaces, and both remain retrievable. That is
 * not a storage preference; a pharmacist may already be holding a printout of the old
 * one, and a record that can change after it leaves the building cannot be reconciled
 * with the paper in somebody's hand.
 *
 * `PrescriptionsService` is written so this is structural rather than a convention —
 * see the note there.
 */
@Schema({ timestamps: true, collection: 'prescriptions' })
export class Prescription {
  @Prop({ type: Types.ObjectId, ref: 'Consultation', required: true, index: true })
  consultationId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'DoctorProfile', required: true, index: true })
  doctorId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  patientId!: Types.ObjectId;

  @Prop({ type: String, required: true, enum: PRESCRIPTION_KIND_VALUES })
  kind!: PrescriptionKind;

  @Prop({ type: [PrescriptionMedicineSchema], default: [] })
  medicines!: PrescriptionMedicine[];

  @Prop({ type: String, default: '' })
  advice!: string;

  @Prop({ type: String, default: '' })
  dietAdvice!: string;

  @Prop({ type: Number, default: null })
  followUpAfterDays!: number | null;

  /** Storage key for a scanned script (`kind === 'uploaded'`). Never a URL — see below. */
  @Prop({ type: String, default: null })
  uploadedObjectKey!: string | null;

  /**
   * Storage key for the rendered PDF.
   *
   * Null until the render succeeds. A prescription exists the moment it is issued; the
   * PDF is a view of it. Tying the record's existence to a renderer would mean a
   * transient failure loses a clinical document.
   */
  @Prop({ type: String, default: null })
  pdfObjectKey!: string | null;

  /**
   * The prescription this one corrects.
   *
   * Unique where present, so a single prescription cannot be superseded twice — two
   * corrections of one original would leave nothing able to say which is current.
   */
  @Prop({ type: Types.ObjectId, ref: 'Prescription', default: null })
  supersedesId!: Types.ObjectId | null;

  @Prop({ type: PrescriptionSnapshotSchema, required: true })
  snapshot!: PrescriptionSnapshot;
}

export const PrescriptionSchema = SchemaFactory.createForClass(Prescription);

/** The patient portal, newest first. */
PrescriptionSchema.index({ patientId: 1, createdAt: -1 });

/**
 * One correction per original.
 *
 * `partialFilterExpression` on `$type`, **not** `sparse` — sparse skips a *missing*
 * field, not a `null` one, and this field defaults to null. Every prescription that is
 * not a correction would otherwise collide on the second one. Three indexes had this
 * bug in phase 5; see the note in build/PROGRESS.md.
 */
PrescriptionSchema.index(
  { supersedesId: 1 },
  {
    unique: true,
    partialFilterExpression: { supersedesId: { $type: 'objectId' } },
  },
);
