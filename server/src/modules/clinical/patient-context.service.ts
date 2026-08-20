import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type {
  DoctorPatientList,
  MedicalReport as MedicalReportDto,
  PatientContext,
  PatientHistoryConsultation,
  PatientHistoryPrescription,
} from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { AuditService } from '../audit/audit.module';
import { ConsultationsService, type Actor } from '../consultations/consultations.service';
import { DoctorsService } from '../doctors/doctors.service';
import { UsersService } from '../users/users.service';
import { ConsultationNotes } from './consultation-notes.schema';
import { Prescription } from './prescription.schema';
import { ageFrom } from './prescriptions.service';
import { ReportsService } from './reports.service';

/**
 * What a practitioner sees about the person in front of them.
 *
 * This is the most privacy-sensitive read in the platform and the rules are worth
 * stating plainly, because they were a deliberate decision rather than a default:
 *
 * ## Cross-doctor history is returned
 *
 * A Vaidya can see diagnoses and prescriptions written by **other** practitioners for
 * this patient. Clinically that is the point — prescribing without knowing what a
 * colleague started last month is how interactions happen — and the alternative, a
 * doctor seeing only their own notes, makes the panel worse than the paper file it
 * replaces.
 *
 * ## Every read is attributed and audited
 *
 * Each entry names the practitioner who wrote it, and every call writes
 * `patient.context.viewed` to `auditLogs`. That pairing is what makes the disclosure
 * defensible under the DPDP Act: the access is purpose-limited to a treatment
 * relationship the database can prove, and it is answerable afterwards.
 *
 * ## What is deliberately absent
 *
 * **Medicine reminders and the dose log.** `doseLogs` has no `doctorId` and no
 * doctor-facing route anywhere in the codebase — that was a considered boundary when
 * reminders shipped, and opening it is a consent question, not a schema one. "Current
 * medicines" is answered from prescriptions instead.
 *
 * ## Authorisation
 *
 * Two ways in, and both are queries rather than claims: being a party to the named
 * consultation, or sharing a completed consultation with the patient. Everything else
 * answers **404, never 403** — a 403 confirms the patient exists, which turns this
 * endpoint into a directory.
 */
@Injectable()
export class PatientContextService {
  constructor(
    @InjectModel(ConsultationNotes.name)
    private readonly notes: Model<ConsultationNotes>,
    @InjectModel(Prescription.name)
    private readonly prescriptions: Model<Prescription>,
    private readonly consultations: ConsultationsService,
    private readonly doctors: DoctorsService,
    private readonly users: UsersService,
    private readonly reports: ReportsService,
    private readonly audit: AuditService,
  ) {}

  /**
   * The panel beside the video call.
   *
   * The consultation is the authorisation: whoever is a party to it may read the
   * patient's history. A patient calling it on their own consultation gets their own
   * record, which is their right under the DPDP Act — but without another patient's
   * contact details, since `includeContact` is false for them.
   */
  async forConsultation(consultationId: string, actor: Actor): Promise<PatientContext> {
    // Throws 404 for a consultation this caller is not party to, before anything else
    // is read. The single definition of "party" lives in ConsultationsService.
    const consultation = await this.consultations.get(consultationId, actor);
    const patientId = new Types.ObjectId(consultation.patientId);

    return this.assemble(patientId, actor, {
      includeContact: actor.role === 'doctor',
      reason: 'consultation',
      consultationId,
    });
  }

  /**
   * The same context, reached from the practitioner's patient list.
   *
   * Gated on having actually treated them — `hasSharedConsultation` is a query against
   * consultations that reached `in_call` or `completed`, so a booking somebody let
   * lapse does not unlock a stranger's clinical history.
   */
  async forDoctorPatient(patientId: string, actor: Actor): Promise<PatientContext> {
    if (!Types.ObjectId.isValid(patientId)) throw noSuchPatient();
    if (actor.role !== 'doctor' || !actor.doctorId) throw noSuchPatient();

    const patient = new Types.ObjectId(patientId);

    if (!(await this.consultations.hasSharedConsultation(actor.doctorId, patient))) {
      throw noSuchPatient();
    }

    return this.assemble(patient, actor, { includeContact: true, reason: 'patient_list' });
  }

  /** The practitioner's own patient list. */
  async patientsForDoctor(
    actor: Actor,
    options: { page?: number; limit?: number; q?: string },
  ): Promise<DoctorPatientList> {
    if (actor.role !== 'doctor' || !actor.doctorId) throw noSuchPatient();

    const result = await this.consultations.patientsForDoctor(actor.doctorId, options);

    // The most recent diagnosis per patient, for the list row. One query for the page
    // rather than one per patient.
    const latest = await this.latestDiagnosisFor(result.data.map((row) => row.patientId));
    const counts = await this.prescriptionCountsFor(result.data.map((row) => row.patientId));

    return {
      data: result.data.map((row) => ({
        patientId: row.patientId.toString(),
        name: row.name,
        age: ageFrom(row.dateOfBirth),
        ...(row.gender ? { gender: row.gender as 'male' | 'female' | 'other' } : {}),
        consultations: row.consultations,
        lastConsultationAt: row.lastConsultationAt.toISOString(),
        lastConsultationId: row.lastConsultationId.toString(),
        lastDiagnosis: latest.get(row.patientId.toString()) ?? null,
        prescriptions: counts.get(row.patientId.toString()) ?? 0,
      })),
      meta: { page: result.page, limit: result.limit, total: result.total },
    };
  }

  // ---------------------------------------------------------------- internal --

  private async assemble(
    patientId: Types.ObjectId,
    actor: Actor,
    options: { includeContact: boolean; reason: string; consultationId?: string },
  ): Promise<PatientContext> {
    const patient = await this.users.rawById(patientId);
    if (!patient) throw noSuchPatient();

    const consultations = await this.consultations.historyForPatient(patientId);
    const consultationIds = consultations.map((row) => row._id);

    /*
      Reports are scoped more tightly than the rest of this payload, and on purpose.

      Diagnoses and prescriptions are a clinician's findings, written to be read by the
      next clinician — that is what makes cross-doctor history clinically right. A
      report is a *file the patient attached to one particular call*, and
      `ReportsService.assertMayRead` says a doctor's licence to open one comes from that
      consultation and nothing else. So this panel shows the reports on consultations
      **this practitioner was party to**, not every report the patient has ever
      uploaded. A patient reading their own context sees all of theirs.
    */
    const readableConsultationIds =
      actor.role === 'patient'
        ? consultationIds
        : consultations
            .filter((row) => actor.doctorId && row.doctorId.equals(actor.doctorId))
            .map((row) => row._id);

    const [notes, prescriptions, reports, doctorNames] = await Promise.all([
      this.notes.find({ consultationId: { $in: consultationIds } }).lean(),
      this.prescriptions.find({ patientId }).sort({ createdAt: -1 }).limit(50).lean(),
      this.reports.listForConsultationIds(readableConsultationIds),
      this.doctors.namesForProfiles(
        [...new Set(consultations.map((row) => row.doctorId.toString()))].map(
          (id) => new Types.ObjectId(id),
        ),
      ),
    ]);

    const notesByConsultation = new Map(
      notes.map((note) => [note.consultationId.toString(), note]),
    );

    // Which prescriptions have been replaced by a later correction. A superseded dose
    // must be visibly superseded — that is the entire reason corrections are a new
    // document rather than an edit.
    const supersededIds = new Set(
      prescriptions
        .map((row) => row.supersedesId?.toString())
        .filter((id): id is string => Boolean(id)),
    );

    const mine = (doctorId: Types.ObjectId): boolean =>
      Boolean(actor.doctorId && doctorId.equals(actor.doctorId));

    const historyConsultations: PatientHistoryConsultation[] = consultations.map((row) => {
      const note = notesByConsultation.get(row._id.toString());

      return {
        id: row._id.toString(),
        at: (row.get('createdAt') as Date).toISOString(),
        status: row.status,
        type: row.type,
        doctorName: doctorNames.get(row.doctorId.toString()) ?? row.snapshot.doctorName,
        mine: mine(row.doctorId),
        chiefComplaint: note?.chiefComplaint || null,
        findings: note?.findings || null,
        prakriti: note?.prakriti ?? null,
        notes: note?.notes || null,
        diagnoses: (note?.diagnosis ?? []).map((entry) => ({
          name: entry.name,
          code: entry.code ?? null,
        })),
      };
    });

    const historyPrescriptions: PatientHistoryPrescription[] = prescriptions.map((row) => ({
      id: row._id.toString(),
      at: (row as unknown as { createdAt: Date }).createdAt.toISOString(),
      doctorName: doctorNames.get(row.doctorId.toString()) ?? '',
      mine: mine(row.doctorId),
      consultationId: row.consultationId.toString(),
      superseded: supersededIds.has(row._id.toString()),
      advice: row.advice || null,
      medicines: row.medicines.map((medicine) => ({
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
    }));

    /*
      The audit row, written on every read.

      Field names and counts only — never a diagnosis, never a medicine. The log records
      *that* somebody looked at a patient's history and when, which is the DPDP
      obligation; restating the clinical content inside it would create a second,
      less-guarded copy of exactly the data the endpoint is careful about (rule 8).
    */
    await this.audit.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'patient.context.viewed',
      entityType: 'patient',
      entityId: patientId,
      after: {
        reason: options.reason,
        ...(options.consultationId ? { consultationId: options.consultationId } : {}),
        consultations: historyConsultations.length,
        prescriptions: historyPrescriptions.length,
        // Whether this read crossed into another practitioner's records — the fact
        // somebody reviewing the log would actually be looking for.
        crossDoctor: historyConsultations.some((entry) => !entry.mine),
      },
    });

    return {
      patient: {
        patientId: patientId.toString(),
        name: patient.name,
        age: ageFrom(patient.dateOfBirth),
        ...(patient.gender ? { gender: patient.gender } : {}),
        // Only for the treating practitioner, and never on the patient list. It is how
        // support reaches somebody whose call is failing; it is not a directory.
        phone: options.includeContact ? patient.phone : null,
        occupation: patient.occupation,
        allergies: patient.allergies,
      },
      consultations: historyConsultations,
      prescriptions: historyPrescriptions,
      reports,
      totals: {
        consultations: historyConsultations.length,
        withMe: historyConsultations.filter((entry) => entry.mine).length,
        prescriptions: historyPrescriptions.length,
        firstSeenAt:
          historyConsultations[historyConsultations.length - 1]?.at ?? null,
        lastSeenAt: historyConsultations[0]?.at ?? null,
      },
    };
  }

  /** The most recent recorded diagnosis per patient, for a list row. */
  private async latestDiagnosisFor(
    patientIds: Types.ObjectId[],
  ): Promise<Map<string, string>> {
    if (patientIds.length === 0) return new Map();

    const rows = await this.notes
      .find(
        { patientId: { $in: patientIds }, 'diagnosis.0': { $exists: true } },
        { patientId: 1, diagnosis: 1 },
      )
      .sort({ createdAt: -1 })
      .lean();

    const latest = new Map<string, string>();

    for (const row of rows) {
      const key = row.patientId.toString();
      // Sorted newest first, so the first one seen per patient wins.
      if (!latest.has(key) && row.diagnosis[0]) latest.set(key, row.diagnosis[0].name);
    }

    return latest;
  }

  private async prescriptionCountsFor(
    patientIds: Types.ObjectId[],
  ): Promise<Map<string, number>> {
    if (patientIds.length === 0) return new Map();

    const rows = await this.prescriptions.aggregate<{ _id: Types.ObjectId; count: number }>([
      { $match: { patientId: { $in: patientIds } } },
      { $group: { _id: '$patientId', count: { $sum: 1 } } },
    ]);

    return new Map(rows.map((row) => [row._id.toString(), row.count]));
  }
}

/** Reports the caller may see, already shaped. */
export type PatientReports = MedicalReportDto[];

function noSuchPatient(): AppException {
  return new AppException(ErrorCode.NOT_FOUND, 'No such patient.', 404);
}
