import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type ConsultationNotesDocument = HydratedDocument<ConsultationNotes>;

@Schema({ _id: false })
export class Diagnosis {
  @Prop({ type: String, required: true })
  name!: string;

  /** An ICD or NAMASTE code where the Vaidya has one. Free text is the norm. */
  @Prop({ type: String, default: null })
  code!: string | null;
}

export const DiagnosisSchema = SchemaFactory.createForClass(Diagnosis);

/**
 * The Vaidya's clinical record for one consultation (docs/data-model.md).
 *
 * **One document per consultation, enforced by a unique index.** Notes are edited
 * during and after a call, so unlike a prescription this is mutable — but there is
 * exactly one of them, and `PUT` replaces it rather than appending a second. Two notes
 * for one consultation is the shape of v1's problem: two records of the same fact,
 * disagreeing, with nothing to say which is current.
 *
 * Every text field here is clinical and is redacted from logs (rule 8).
 */
@Schema({ timestamps: true, collection: 'consultationNotes' })
export class ConsultationNotes {
  @Prop({ type: Types.ObjectId, ref: 'Consultation', required: true, unique: true, index: true })
  consultationId!: Types.ObjectId;

  /** The doctor profile that wrote them. */
  @Prop({ type: Types.ObjectId, ref: 'DoctorProfile', required: true, index: true })
  doctorId!: Types.ObjectId;

  /**
   * Denormalised so `GET /patients/{id}/diagnosis-history` is one query.
   *
   * Not a violation of rule 1: it is the *key* the history is looked up by, and it is
   * immutable — a consultation's patient never changes. The mutable facts about that
   * patient still live on `users`.
   */
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  patientId!: Types.ObjectId;

  @Prop({ type: String, default: '' })
  chiefComplaint!: string;

  @Prop({ type: String, default: '' })
  findings!: string;

  @Prop({ type: [DiagnosisSchema], default: [] })
  diagnosis!: Diagnosis[];

  /** Ayurvedic constitution — vata, pitta, kapha or a combination. */
  @Prop({ type: String, default: null })
  prakriti!: string | null;

  @Prop({ type: String, default: '' })
  notes!: string;
}

export const ConsultationNotesSchema = SchemaFactory.createForClass(ConsultationNotes);

/** The diagnosis-history query: this patient's notes, most recent first. */
ConsultationNotesSchema.index({ patientId: 1, createdAt: -1 });
