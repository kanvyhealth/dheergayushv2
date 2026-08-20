import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { PinoLogger } from 'nestjs-pino';
import type {
  CreatePrescriptionRequest,
  Prescription as PrescriptionDto,
  UploadPrescriptionRequest,
} from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { AuditService } from '../audit/audit.module';
import { ConsultationsService, type Actor } from '../consultations/consultations.service';
import { DoctorsService } from '../doctors/doctors.service';
import { UsersService } from '../users/users.service';
import { UploadsService } from '../uploads/uploads.service';
import { Prescription, type PrescriptionDocument } from './prescription.schema';
import { PrescriptionPdfService } from './prescription-pdf.service';

/**
 * Prescriptions. **Issued once, never edited.**
 *
 * The immutability is meant to be structural rather than a rule people remember, so it
 * is worth saying exactly what holds it up, because the next person to add a feature
 * here will be tempted:
 *
 * 1. **This service exposes no update.** There is no `update`, no `patch`, no
 *    `findOneAndUpdate` on a prescription's clinical content anywhere in the codebase.
 *    The controller therefore has nothing to route to — the phase-7 e2e asserts that
 *    `PATCH` and `PUT` on `/prescriptions/{id}` both 404, which is the honest way to
 *    prove "no route permits it".
 * 2. **A correction is a new document** whose `supersedesId` points at the original,
 *    and a unique partial index means one original can be superseded exactly once.
 *    Both remain retrievable, because a pharmacist may be holding a printout of the
 *    old one.
 * 3. **The snapshot is written at issue.** A Vaidya who later corrects the spelling of
 *    their name does not rewrite what was handed to a patient last March.
 *
 * The one field that is written after creation is `pdfObjectKey`, and that is
 * deliberate: the PDF is a *rendering* of the prescription, not part of it. Tying the
 * record's existence to a renderer would mean a transient failure loses a clinical
 * document.
 */
@Injectable()
export class PrescriptionsService {
  constructor(
    @InjectModel(Prescription.name)
    private readonly prescriptions: Model<Prescription>,
    private readonly consultations: ConsultationsService,
    private readonly doctors: DoctorsService,
    private readonly users: UsersService,
    private readonly uploads: UploadsService,
    private readonly pdf: PrescriptionPdfService,
    private readonly audit: AuditService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PrescriptionsService.name);
  }

  /** Issues a digital prescription and renders its PDF. */
  async issue(
    consultationId: string,
    actor: Actor,
    body: CreatePrescriptionRequest,
  ): Promise<PrescriptionDto> {
    const consultation = await this.requireTreatingDoctor(consultationId, actor);

    if (body.medicines.length === 0) {
      throw new AppException(
        ErrorCode.VALIDATION_FAILED,
        'A prescription needs at least one medicine.',
        422,
      );
    }

    const supersedes = body.supersedesId
      ? await this.requireSupersedable(body.supersedesId, consultation.id)
      : null;

    const created = await this.create({
      consultation,
      actor,
      kind: 'digital',
      medicines: body.medicines.map((medicine) => ({
        productId: medicine.productId ? new Types.ObjectId(medicine.productId) : null,
        name: medicine.name,
        form: medicine.form ?? null,
        dosage: medicine.dosage,
        anupana: medicine.anupana ?? null,
        timing: medicine.timing,
        durationDays: medicine.durationDays,
        instructions: medicine.instructions ?? null,
        // The practitioner's own number of packs, or null meaning "one". Never derived
        // from `dosage` — see the note on the schema field.
        quantity: medicine.quantity ?? null,
      })),
      advice: body.advice ?? '',
      dietAdvice: body.dietAdvice ?? '',
      followUpAfterDays: body.followUpAfterDays ?? null,
      supersedesId: supersedes,
      uploadedObjectKey: null,
    });

    return this.toDto(await this.render(created));
  }

  /**
   * Attaches a photographed handwritten script (task 8).
   *
   * The same record type with `kind: 'uploaded'` rather than a second collection —
   * a prescription is a prescription, and the patient portal, the pharmacist's view
   * and `to-cart` should not each need to know there are two kinds of them.
   */
  async attachScan(
    consultationId: string,
    actor: Actor,
    body: UploadPrescriptionRequest,
  ): Promise<PrescriptionDto> {
    const consultation = await this.requireTreatingDoctor(consultationId, actor);

    if (!this.uploads.ownsKey(actor.userId, 'prescription_scan', body.objectKey)) {
      throw new AppException(ErrorCode.NOT_FOUND, 'No such upload.', 404);
    }

    const created = await this.create({
      consultation,
      actor,
      kind: 'uploaded',
      medicines: [],
      advice: body.advice ?? '',
      dietAdvice: '',
      followUpAfterDays: null,
      supersedesId: null,
      uploadedObjectKey: body.objectKey,
    });

    // No PDF: the scan *is* the document. Rendering our own around somebody's
    // handwriting would produce a second artefact that disagrees with the first.
    return this.toDto(created);
  }

  /** One prescription, if the caller is a party to its consultation. */
  async get(prescriptionId: string, actor: Actor): Promise<PrescriptionDto> {
    return this.toDto(await this.requireReadable(prescriptionId, actor));
  }

  /** A short-lived signed URL for the rendered PDF, or the scan. */
  async fileUrl(prescriptionId: string, actor: Actor): Promise<{ url: string; expiresAt: string }> {
    const prescription = await this.requireReadable(prescriptionId, actor);
    const key = prescription.pdfObjectKey ?? prescription.uploadedObjectKey;

    if (!key) {
      // A digital prescription whose render failed. The record is real and readable
      // through the API; only the paper version is missing, and saying so is better
      // than a 404 that suggests the prescription does not exist.
      throw new AppException(
        ErrorCode.DEPENDENCY_UNAVAILABLE,
        'The prescription document is still being prepared. Please try again shortly.',
        503,
      );
    }

    const url = await this.uploads.signedReadUrl(key);
    return { url, expiresAt: new Date(Date.now() + 120_000).toISOString() };
  }

  async listForPatient(
    patientId: Types.ObjectId,
    options: { page?: number; limit?: number } = {},
  ): Promise<{ data: PrescriptionDto[]; total: number; page: number; limit: number }> {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(50, Math.max(1, options.limit ?? 20));

    const [total, rows] = await Promise.all([
      this.prescriptions.countDocuments({ patientId }),
      this.prescriptions
        .find({ patientId })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    return { data: rows.map((row) => this.toDto(row)), total, page, limit };
  }

  async listForConsultation(consultationId: string, actor: Actor): Promise<PrescriptionDto[]> {
    await this.consultations.get(consultationId, actor);

    const rows = await this.prescriptions
      .find({ consultationId: new Types.ObjectId(consultationId) })
      .sort({ createdAt: 1 });

    return rows.map((row) => this.toDto(row));
  }

  /**
   * The catalogue medicines on a prescription, for `to-cart`.
   *
   * Phase 8 owns the cart. This is the half that belongs here — deciding *which*
   * medicines are orderable is a fact about the prescription, and it should not be
   * re-derived in the store module.
   */
  async catalogueMedicines(
    prescriptionId: string,
    actor: Actor,
  ): Promise<{ productId: Types.ObjectId; quantity: number }[]> {
    const prescription = await this.requireReadable(prescriptionId, actor);

    return prescription.medicines
      .filter((medicine) => medicine.productId)
      .map((medicine) => ({
        productId: medicine.productId as Types.ObjectId,
        // The practitioner's number of packs. This used to be hardcoded to 1, which
        // meant a Vaidya prescribing a two-month course sent one pack to the basket and
        // the patient ran out halfway through without knowing why.
        quantity: medicine.quantity ?? 1,
      }));
  }

  /** The prescription document, for callers that need the medicines themselves. */
  async requireReadableFor(
    prescriptionId: string,
    actor: Actor,
  ): Promise<PrescriptionDocument> {
    return this.requireReadable(prescriptionId, actor);
  }

  /**
   * Has a later correction replaced this prescription?
   *
   * The store's prescription gate asks this at checkout rather than trusting what was
   * true when the doctor filled the cart. A correction issued in between changes the
   * dose, and dispensing against the superseded one is dispensing the wrong thing —
   * which is the entire reason corrections are a new document rather than an edit.
   */
  async isSuperseded(prescriptionId: Types.ObjectId): Promise<boolean> {
    return (await this.prescriptions.countDocuments({ supersedesId: prescriptionId })) > 0;
  }

  // ---------------------------------------------------------------- internal --

  private async create(input: {
    consultation: { id: string; patientId: string; doctorId: string };
    actor: Actor;
    kind: 'digital' | 'uploaded';
    medicines: PrescriptionDocument['medicines'];
    advice: string;
    dietAdvice: string;
    followUpAfterDays: number | null;
    supersedesId: Types.ObjectId | null;
    uploadedObjectKey: string | null;
  }): Promise<PrescriptionDocument> {
    const profile = await this.doctors.rawProfile(input.consultation.doctorId);
    if (!profile) throw new AppException(ErrorCode.NOT_FOUND, 'No such practitioner.', 404);

    const doctorName =
      (await this.users.namesFor([profile.userId])).get(profile.userId.toString()) ?? '';

    try {
      return await this.prescriptions.create({
        consultationId: new Types.ObjectId(input.consultation.id),
        doctorId: new Types.ObjectId(input.consultation.doctorId),
        patientId: new Types.ObjectId(input.consultation.patientId),
        kind: input.kind,
        medicines: input.medicines,
        advice: input.advice,
        dietAdvice: input.dietAdvice,
        followUpAfterDays: input.followUpAfterDays,
        uploadedObjectKey: input.uploadedObjectKey,
        supersedesId: input.supersedesId,
        // Read now, frozen now. Everything on it is required on the printed document
        // by the Telemedicine Practice Guidelines 2020.
        snapshot: {
          doctorName,
          qualifications: profile.qualifications,
          registrationNumber: profile.registrationNumber,
          issuedAt: new Date(),
        },
      });
    } catch (error) {
      if (isDuplicateKey(error)) {
        // Two corrections of one original, issued together. The unique partial index
        // is the guard; this turns it into an answer a client can act on.
        throw new AppException(
          ErrorCode.CONFLICT,
          'That prescription has already been corrected.',
          409,
        );
      }
      throw error;
    }
  }

  /**
   * Renders the PDF and records where it went.
   *
   * A failure here is logged and swallowed. The prescription has been issued — it is
   * in the database, the patient can read it through the API, and `to-cart` works.
   * Throwing would roll the whole request back and lose a clinical record because a
   * font failed to load.
   */
  private async render(prescription: PrescriptionDocument): Promise<PrescriptionDocument> {
    try {
      const patient = await this.users.findById(prescription.patientId);

      const objectKey = await this.pdf.renderAndStore(prescription, {
        name: patient?.name ?? '',
        // The DTO carries an ISO string; the prescription needs whole years.
        age: ageFrom(patient?.dateOfBirth ? new Date(patient.dateOfBirth) : null),
        gender: patient?.gender ?? null,
      });

      // The one post-creation write, and it touches nothing clinical.
      prescription.pdfObjectKey = objectKey;
      await prescription.save();
    } catch (error) {
      this.logger.error(
        { err: error, prescriptionId: prescription._id.toString() },
        'prescription PDF render failed — the prescription itself is issued',
      );
    }

    await this.audit.record({
      actorId: prescription.doctorId,
      actorRole: 'doctor',
      action: 'prescription.issued',
      entityType: 'prescription',
      entityId: prescription._id,
      // The count, never the medicines. A prescription is health data (rule 8).
      after: { kind: prescription.kind, medicineCount: prescription.medicines.length },
    });

    return prescription;
  }

  /** Only the doctor who took the consultation may prescribe on it. */
  private async requireTreatingDoctor(
    consultationId: string,
    actor: Actor,
  ): Promise<{ id: string; patientId: string; doctorId: string }> {
    const consultation = await this.consultations.get(consultationId, actor);

    if (actor.role !== 'doctor' || !actor.doctorId) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Only the practitioner can issue a prescription.',
        403,
      );
    }

    if (!['in_call', 'completed'].includes(consultation.status)) {
      // A prescription without a consultation behind it is exactly what the
      // Telemedicine Practice Guidelines exist to prevent.
      throw new AppException(
        ErrorCode.INVALID_TRANSITION,
        'A prescription can only be issued for a consultation that has taken place.',
        409,
        { status: consultation.status },
      );
    }

    return {
      id: consultation.id,
      patientId: consultation.patientId,
      doctorId: consultation.doctorId,
    };
  }

  private async requireSupersedable(
    supersedesId: string,
    consultationId: string,
  ): Promise<Types.ObjectId> {
    if (!Types.ObjectId.isValid(supersedesId)) throw notFound();

    const original = await this.prescriptions.findById(supersedesId);
    if (!original) throw notFound();

    if (original.consultationId.toString() !== consultationId) {
      // A correction belongs to the same consultation as the thing it corrects.
      // Without this a doctor could chain one patient's prescription to another's.
      throw new AppException(
        ErrorCode.VALIDATION_FAILED,
        'A correction must belong to the same consultation as the prescription it replaces.',
        422,
      );
    }

    return original._id;
  }

  private async requireReadable(
    prescriptionId: string,
    actor: Actor,
  ): Promise<PrescriptionDocument> {
    if (!Types.ObjectId.isValid(prescriptionId)) throw notFound();

    const prescription = await this.prescriptions.findById(prescriptionId);
    if (!prescription) throw notFound();

    try {
      // Party to the consultation — the same single definition used everywhere else.
      await this.consultations.get(prescription.consultationId.toString(), actor);
    } catch {
      throw notFound();
    }

    return prescription;
  }

  private toDto(record: PrescriptionDocument): PrescriptionDto {
    return {
      id: record._id.toString(),
      consultationId: record.consultationId.toString(),
      doctorId: record.doctorId.toString(),
      patientId: record.patientId.toString(),
      kind: record.kind,
      medicines: record.medicines.map((medicine) => ({
        ...(medicine.productId ? { productId: medicine.productId.toString() } : {}),
        name: medicine.name,
        ...(medicine.form ? { form: medicine.form } : {}),
        dosage: medicine.dosage,
        anupana: medicine.anupana,
        timing: medicine.timing,
        durationDays: medicine.durationDays,
        instructions: medicine.instructions,
        quantity: medicine.quantity ?? null,
      })),
      advice: record.advice,
      dietAdvice: record.dietAdvice,
      followUpAfterDays: record.followUpAfterDays,
      /*
        Not a URL. `GET /prescriptions/{id}/pdf` mints a short-lived signed one after
        checking the caller — a permanent link to a prescription sitting in a JSON
        response is a permanent link to health data.
      */
      uploadedFileUrl: null,
      pdfUrl: null,
      ...(record.supersedesId ? { supersedesId: record.supersedesId.toString() } : {}),
      snapshot: {
        doctorName: record.snapshot.doctorName,
        qualifications: record.snapshot.qualifications,
        registrationNumber: record.snapshot.registrationNumber,
        issuedAt: record.snapshot.issuedAt.toISOString(),
      },
      createdAt: (record.get('createdAt') as Date).toISOString(),
    };
  }
}

/** Whole years, the way a prescription states an age. Null when we do not know. */
export function ageFrom(dateOfBirth: Date | null, now = new Date()): number | null {
  if (!dateOfBirth) return null;

  let age = now.getFullYear() - dateOfBirth.getFullYear();
  const monthDelta = now.getMonth() - dateOfBirth.getMonth();

  // Not yet had this year's birthday.
  if (monthDelta < 0 || (monthDelta === 0 && now.getDate() < dateOfBirth.getDate())) {
    age -= 1;
  }

  return age >= 0 ? age : null;
}

function notFound(): AppException {
  return new AppException(ErrorCode.NOT_FOUND, 'No such prescription.', 404);
}

function isDuplicateKey(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000;
}
