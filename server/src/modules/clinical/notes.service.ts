import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type {
  ConsultationNotes as ConsultationNotesDto,
  ConsultationNotesInput,
  DiagnosisHistoryEntry,
} from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { AuditService } from '../audit/audit.module';
import { ConsultationsService, type Actor } from '../consultations/consultations.service';
import { DoctorsService } from '../doctors/doctors.service';
import { UsersService } from '../users/users.service';
import { ConsultationNotes, type ConsultationNotesDocument } from './consultation-notes.schema';

/**
 * The Vaidya's clinical record for a consultation, and the history it builds up.
 *
 * Unlike a prescription, notes are **mutable** — a doctor types during a call and
 * tidies afterwards. What is fixed is that there is exactly one note per consultation
 * (a unique index), so "the notes" is never ambiguous.
 *
 * Two authorisation rules, and they differ:
 *
 *   - **Notes** follow the consultation: whoever is a party may read them, and only the
 *     treating doctor may write them. A patient reading their own clinical notes is
 *     their right under the DPDP Act, and it is also why `findings` is written for a
 *     patient to see rather than as shorthand.
 *   - **Diagnosis history** is doctors only, and only for a patient they share a
 *     consultation with — see `historyFor`.
 */
@Injectable()
export class NotesService {
  constructor(
    @InjectModel(ConsultationNotes.name)
    private readonly notes: Model<ConsultationNotes>,
    private readonly consultations: ConsultationsService,
    private readonly doctors: DoctorsService,
    private readonly users: UsersService,
    private readonly audit: AuditService,
  ) {}

  /** Either party may read. Absent notes are an empty record, not a 404. */
  async get(consultationId: string, actor: Actor): Promise<ConsultationNotesDto> {
    const consultation = await this.consultations.get(consultationId, actor);
    const existing = await this.notes.findOne({
      consultationId: new Types.ObjectId(consultationId),
    });

    if (existing) return toDto(existing);

    /*
      An empty record rather than a 404.

      A consultation the doctor has not written up yet genuinely has no notes, and that
      is different from "no such consultation" — which is what a 404 here would say to
      a patient checking whether their Vaidya had written anything.
    */
    return {
      consultationId,
      doctorId: consultation.doctorId,
      chiefComplaint: '',
      findings: '',
      diagnosis: [],
      prakriti: null,
      notes: '',
      updatedAt: new Date(0).toISOString(),
    };
  }

  /**
   * Writes the notes. Treating doctor only.
   *
   * An upsert rather than create-or-update: the doctor's editor saves repeatedly during
   * a call, and a second save must replace the first rather than collide with the
   * unique index.
   */
  async save(
    consultationId: string,
    actor: Actor,
    input: ConsultationNotesInput,
  ): Promise<ConsultationNotesDto> {
    const consultation = await this.consultations.get(consultationId, actor);

    if (actor.role !== 'doctor' || !actor.doctorId) {
      // A patient is a party to the consultation and may *read* the notes. Writing
      // them is a clinical act.
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Only the practitioner can write clinical notes.',
        403,
      );
    }

    const saved = await this.notes.findOneAndUpdate(
      { consultationId: new Types.ObjectId(consultationId) },
      {
        $set: {
          doctorId: actor.doctorId,
          patientId: new Types.ObjectId(consultation.patientId),
          chiefComplaint: input.chiefComplaint ?? '',
          findings: input.findings ?? '',
          diagnosis: (input.diagnosis ?? []).map((entry) => ({
            name: entry.name,
            code: entry.code ?? null,
          })),
          prakriti: input.prakriti ?? null,
          notes: input.notes ?? '',
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    );

    // The *fact* of a clinical write, never its content — diagnosis and findings are
    // exactly what rule 8 keeps out of anything log-shaped.
    await this.audit.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'consultation.notes.saved',
      entityType: 'consultation',
      entityId: new Types.ObjectId(consultationId),
      after: { diagnosisCount: saved.diagnosis.length },
    });

    return toDto(saved);
  }

  /**
   * Past diagnoses for a patient (task 6).
   *
   * **Restricted to doctors who share a consultation with that patient**, and the check
   * is a query rather than a claim: `consultations.listForDoctor` is not consulted, we
   * ask directly whether any note exists for this patient written by any doctor *and*
   * whether this doctor has ever treated them. A doctor who has never seen this patient
   * gets a 404 — not a 403, which would confirm the patient exists.
   *
   * This is the endpoint most likely to be abused if it is wrong: a doctor id plus a
   * patient id is enough to read somebody's clinical history, and both are visible in
   * ordinary use.
   */
  async historyFor(patientId: string, actor: Actor): Promise<DiagnosisHistoryEntry[]> {
    if (!Types.ObjectId.isValid(patientId)) throw noSuchPatient();

    const patient = new Types.ObjectId(patientId);

    if (actor.role === 'patient') {
      // A patient may read their own history and nobody else's.
      if (!patient.equals(actor.userId)) throw noSuchPatient();
    } else if (actor.role === 'doctor') {
      if (!actor.doctorId) throw noSuchPatient();
      if (!(await this.consultations.hasSharedConsultation(actor.doctorId, patient))) {
        throw noSuchPatient();
      }
    } else if (actor.role !== 'admin') {
      throw noSuchPatient();
    }

    const rows = await this.notes
      .find({ patientId: patient, 'diagnosis.0': { $exists: true } })
      .sort({ createdAt: -1 })
      .limit(50);

    const names = await this.doctorNames(rows.map((row) => row.doctorId));

    return rows.map((row) => ({
      consultationId: row.consultationId.toString(),
      at: (row.get('createdAt') as Date).toISOString(),
      // Who diagnosed it. A history without attribution is a list of labels, and a
      // Vaidya reading it needs to know whether to ring a colleague about one.
      doctorName: names.get(row.doctorId.toString()) ?? '',
      diagnosis: row.diagnosis.map((entry) => ({ name: entry.name, code: entry.code })),
    }));
  }

  /**
   * Doctor profile ids → display names, in two queries rather than two per row.
   *
   * The name lives on `users` and the profile on `doctorProfiles` (rule 1), so this is
   * a join we do in the application. Batched, because a fifty-entry history would
   * otherwise be a hundred round trips.
   */
  private async doctorNames(doctorIds: Types.ObjectId[]): Promise<Map<string, string>> {
    const unique = [...new Set(doctorIds.map((id) => id.toString()))];
    const profiles = await Promise.all(unique.map((id) => this.doctors.rawProfile(id)));

    const userIds = profiles
      .filter((profile): profile is NonNullable<typeof profile> => Boolean(profile))
      .map((profile) => profile.userId);

    const byUserId = await this.users.namesFor(userIds);
    const byProfileId = new Map<string, string>();

    profiles.forEach((profile, index) => {
      const key = unique[index];
      if (!profile || !key) return;
      byProfileId.set(key, byUserId.get(profile.userId.toString()) ?? '');
    });

    return byProfileId;
  }
}

function noSuchPatient(): AppException {
  return new AppException(ErrorCode.NOT_FOUND, 'No such patient.', 404);
}

function toDto(record: ConsultationNotesDocument): ConsultationNotesDto {
  return {
    consultationId: record.consultationId.toString(),
    doctorId: record.doctorId.toString(),
    chiefComplaint: record.chiefComplaint,
    findings: record.findings,
    diagnosis: record.diagnosis.map((entry) => ({ name: entry.name, code: entry.code })),
    prakriti: record.prakriti,
    notes: record.notes,
    updatedAt: (record.get('updatedAt') as Date).toISOString(),
  };
}
