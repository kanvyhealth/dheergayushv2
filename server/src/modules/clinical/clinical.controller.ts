import { Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import {
  consultationNotesInputSchema,
  createPrescriptionRequestSchema,
  registerReportRequestSchema,
  uploadPrescriptionRequestSchema,
} from '@dheergayush/contracts/schemas';
import type {
  ConsultationNotes,
  ConsultationNotesInput,
  CreatePrescriptionRequest,
  DiagnosisHistoryList,
  DoctorPatientList,
  MedicalReport,
  MedicalReportList,
  PatientContext,
  Prescription,
  PrescriptionList,
  RegisterReportRequest,
  SignedUrl,
  UploadPrescriptionRequest,
} from '@dheergayush/contracts';

import { ZodBody } from '../../common/zod.decorators';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { UserDocument } from '../users/user.schema';
import { DoctorsService } from '../doctors/doctors.service';
import type { Actor } from '../consultations/consultations.service';
import { NotesService } from './notes.service';
import { PatientContextService } from './patient-context.service';
import { PrescriptionsService } from './prescriptions.service';
import { ReportsService } from './reports.service';

/**
 * Clinical records: reports, notes and prescriptions.
 *
 * **There is no route that edits an issued prescription**, and its absence is the
 * feature. `PATCH /prescriptions/{id}` and `PUT /prescriptions/{id}` are not declared
 * here, not declared in the contract, and have nothing to call in the service — a
 * correction is `POST /consultations/{id}/prescriptions` with `supersedesId`. The
 * phase-7 spec asserts both verbs 404, which is the only way to prove a route does not
 * exist rather than merely being guarded.
 *
 * Every read here resolves the actor from the verified token and hands it to the
 * service, which decides. No handler in this file makes an authorisation decision — the
 * rules live in one place per resource so they can be read in one sitting.
 */
@Controller()
export class ClinicalController {
  constructor(
    private readonly reports: ReportsService,
    private readonly notes: NotesService,
    private readonly prescriptions: PrescriptionsService,
    private readonly patientContextService: PatientContextService,
    private readonly doctors: DoctorsService,
  ) {}

  private async actorFor(user: UserDocument): Promise<Actor> {
    if (user.role !== 'doctor') return { userId: user._id, role: user.role };

    const profile = await this.doctors.requireProfileByUserId(user._id);
    return { userId: user._id, role: 'doctor', doctorId: profile._id };
  }

  // ------------------------------------------------------------------ reports --

  @Roles('patient')
  @Post('me/reports')
  @HttpCode(201)
  registerReport(
    @CurrentUser() user: UserDocument,
    @ZodBody(registerReportRequestSchema) body: RegisterReportRequest,
  ): Promise<MedicalReport> {
    return this.reports.register(user._id, user._id, body);
  }

  @Roles('patient')
  @Get('me/reports')
  async listMyReports(@CurrentUser() user: UserDocument): Promise<MedicalReportList> {
    return { data: await this.reports.listForPatient(user._id) };
  }

  /** The in-call viewer (task 4). A doctor sees only what is attached to this call. */
  @Get('consultations/:consultationId/reports')
  async listConsultationReports(
    @CurrentUser() user: UserDocument,
    @Param('consultationId') consultationId: string,
  ): Promise<MedicalReportList> {
    return {
      data: await this.reports.listForConsultation(consultationId, await this.actorFor(user)),
    };
  }

  @Get('reports/:reportId')
  async getReport(
    @CurrentUser() user: UserDocument,
    @Param('reportId') reportId: string,
  ): Promise<MedicalReport> {
    return this.reports.getForActor(reportId, await this.actorFor(user));
  }

  // -------------------------------------------------------------------- notes --

  @Get('consultations/:consultationId/notes')
  async getNotes(
    @CurrentUser() user: UserDocument,
    @Param('consultationId') consultationId: string,
  ): Promise<ConsultationNotes> {
    return this.notes.get(consultationId, await this.actorFor(user));
  }

  @Put('consultations/:consultationId/notes')
  @HttpCode(200)
  async saveNotes(
    @CurrentUser() user: UserDocument,
    @Param('consultationId') consultationId: string,
    @ZodBody(consultationNotesInputSchema) body: ConsultationNotesInput,
  ): Promise<ConsultationNotes> {
    return this.notes.save(consultationId, await this.actorFor(user), body);
  }

  // -------------------------------------------------------- patient context --

  /**
   * The patient's history, for the practitioner in the call.
   *
   * Cross-doctor, attributed, and **audited on every read** — see
   * `PatientContextService` for why those three go together. The consultation is the
   * authorisation: a caller who is not a party to it gets the same 404 as a
   * consultation that does not exist.
   */
  @Get('consultations/:consultationId/patient-context')
  async patientContext(
    @CurrentUser() user: UserDocument,
    @Param('consultationId') consultationId: string,
  ): Promise<PatientContext> {
    return this.patientContextService.forConsultation(
      consultationId,
      await this.actorFor(user),
    );
  }

  /** The practitioner's own patients. No parameter can widen it beyond their own. */
  @Roles('doctor')
  @Get('doctors/me/patients')
  async myPatients(
    @CurrentUser() user: UserDocument,
    @Query() query: Record<string, string | undefined>,
  ): Promise<DoctorPatientList> {
    return this.patientContextService.patientsForDoctor(await this.actorFor(user), {
      page: Number(query['page']) || undefined,
      limit: Number(query['limit']) || undefined,
      ...(query['q'] ? { q: query['q'] } : {}),
    });
  }

  /**
   * One patient's full context, reached from the list.
   *
   * A patient this practitioner has never treated answers 404 — not 403, which would
   * confirm the id belongs to somebody.
   */
  @Roles('doctor')
  @Get('doctors/me/patients/:patientId')
  async myPatient(
    @CurrentUser() user: UserDocument,
    @Param('patientId') patientId: string,
  ): Promise<PatientContext> {
    return this.patientContextService.forDoctorPatient(patientId, await this.actorFor(user));
  }

  /**
   * Past diagnoses (task 6).
   *
   * The route is `/patients/{id}/...` and a patient id is visible in ordinary use, so
   * the guard is the whole endpoint: a doctor must share a consultation with that
   * patient, and anyone else gets the same 404 as a patient who does not exist.
   */
  @Get('patients/:patientId/diagnosis-history')
  async diagnosisHistory(
    @CurrentUser() user: UserDocument,
    @Param('patientId') patientId: string,
  ): Promise<DiagnosisHistoryList> {
    return { data: await this.notes.historyFor(patientId, await this.actorFor(user)) };
  }

  // ------------------------------------------------------------ prescriptions --

  @Roles('doctor')
  @Post('consultations/:consultationId/prescriptions')
  @HttpCode(201)
  async issuePrescription(
    @CurrentUser() user: UserDocument,
    @Param('consultationId') consultationId: string,
    @ZodBody(createPrescriptionRequestSchema) body: CreatePrescriptionRequest,
  ): Promise<Prescription> {
    return this.prescriptions.issue(consultationId, await this.actorFor(user), body);
  }

  /** A photographed handwritten script (task 8). */
  @Roles('doctor')
  @Post('consultations/:consultationId/prescriptions/upload')
  @HttpCode(201)
  async uploadPrescription(
    @CurrentUser() user: UserDocument,
    @Param('consultationId') consultationId: string,
    @ZodBody(uploadPrescriptionRequestSchema) body: UploadPrescriptionRequest,
  ): Promise<Prescription> {
    return this.prescriptions.attachScan(consultationId, await this.actorFor(user), body);
  }

  @Get('consultations/:consultationId/prescriptions')
  async listConsultationPrescriptions(
    @CurrentUser() user: UserDocument,
    @Param('consultationId') consultationId: string,
  ): Promise<PrescriptionList> {
    const data = await this.prescriptions.listForConsultation(
      consultationId,
      await this.actorFor(user),
    );

    return { data, meta: { page: 1, limit: data.length, total: data.length } };
  }

  @Get('me/prescriptions')
  async listMyPrescriptions(
    @CurrentUser() user: UserDocument,
    @Query() query: Record<string, string | undefined>,
  ): Promise<PrescriptionList> {
    const result = await this.prescriptions.listForPatient(user._id, {
      page: Number(query['page']) || undefined,
      limit: Number(query['limit']) || undefined,
    });

    return {
      data: result.data,
      meta: { page: result.page, limit: result.limit, total: result.total },
    };
  }

  @Get('prescriptions/:prescriptionId')
  async getPrescription(
    @CurrentUser() user: UserDocument,
    @Param('prescriptionId') prescriptionId: string,
  ): Promise<Prescription> {
    return this.prescriptions.get(prescriptionId, await this.actorFor(user));
  }

  @Get('prescriptions/:prescriptionId/pdf')
  async getPrescriptionPdf(
    @CurrentUser() user: UserDocument,
    @Param('prescriptionId') prescriptionId: string,
  ): Promise<SignedUrl> {
    const { url, expiresAt } = await this.prescriptions.fileUrl(
      prescriptionId,
      await this.actorFor(user),
    );

    return { url, expiresAt };
  }

  /*
    `POST /prescriptions/{id}/to-cart` is **not** here.

    It reads a prescription and writes a cart, and the store already depends on this
    module for the prescription half — so putting it here would need `CartService` and
    close the loop into a module cycle. It lives on `StoreController` instead, where
    the dependency already points the right way.
  */
}
