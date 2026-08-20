'use server';

import { redirect } from 'next/navigation';

import type {
  ConsultationNotes,
  ConsultationNotesInput,
  CreatePrescriptionRequest,
  DiagnosisHistoryList,
  PatientContext,
  MedicalReport,
  MedicalReportList,
  Prescription,
  PrescriptionList,
  RegisterReportRequest,
  SignUploadRequest,
  SignedUpload,
  SignedUrl,
} from '@dheergayush/client-ts';

import { type ActionResult, attemptAction } from '@/lib/action-result';
import { SessionExpiredError, withFreshSession } from '@/lib/session';

/**
 * Clinical server actions, shared by the consultation screen and the patient portal.
 *
 * They live one level up from either because both the doctor's in-call panel and the
 * patient's records page need the same calls, and a second copy of "how do I upload a
 * report" is how the two screens end up validating differently.
 */
async function run<T>(call: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return await attemptAction(call);
  } catch (error) {
    if (error instanceof SessionExpiredError) redirect('/login');
    throw error;
  }
}

// ------------------------------------------------------------------- uploads --

/**
 * Asks for a signed URL.
 *
 * The server chooses the object key and pins the content type and size into the
 * signature, so nothing the browser sends afterwards can widen what the URL permits.
 */
export async function signUploadAction(
  body: SignUploadRequest,
): Promise<ActionResult<SignedUpload>> {
  return run(() => withFreshSession((api) => api.signUpload({ body })));
}

/**
 * Records an object that has already been uploaded.
 *
 * The server reads the bytes back and sniffs their real type here — the signed PUT only
 * ever pinned what the *client* declared.
 */
export async function registerReportAction(
  body: RegisterReportRequest,
): Promise<ActionResult<MedicalReport>> {
  return run(() => withFreshSession((api) => api.registerReport({ body })));
}

// ------------------------------------------------------------------- reports --

export async function myReportsAction(): Promise<ActionResult<MedicalReportList>> {
  return run(() => withFreshSession((api) => api.listMyReports({})));
}

/**
 * The reports attached to one consultation.
 *
 * Answers 404 to a doctor who is not a party to it — the check is in the API, and this
 * action deliberately does not soften it into an empty list.
 */
export async function consultationReportsAction(
  consultationId: string,
): Promise<ActionResult<MedicalReportList>> {
  return run(() => withFreshSession((api) => api.listConsultationReports({ consultationId })));
}

/** One report with a freshly minted, short-lived URL. Never cache the result. */
export async function reportAction(reportId: string): Promise<ActionResult<MedicalReport>> {
  return run(() => withFreshSession((api) => api.getReport({ reportId })));
}

// --------------------------------------------------------------------- notes --

export async function notesAction(
  consultationId: string,
): Promise<ActionResult<ConsultationNotes>> {
  return run(() => withFreshSession((api) => api.getConsultationNotes({ consultationId })));
}

export async function saveNotesAction(
  consultationId: string,
  body: ConsultationNotesInput,
): Promise<ActionResult<ConsultationNotes>> {
  return run(() => withFreshSession((api) => api.saveConsultationNotes({ consultationId, body })));
}

/**
 * The patient's clinical context, for the practitioner in the call.
 *
 * Cross-doctor and audited on the server — every call to this writes
 * `patient.context.viewed`. That is not something the client can opt out of, which is
 * the point: the disclosure and the record of it are one operation.
 */
export async function patientContextAction(
  consultationId: string,
): Promise<ActionResult<PatientContext>> {
  return run(() =>
    withFreshSession((api) => api.getConsultationPatientContext({ consultationId })),
  );
}

export async function diagnosisHistoryAction(
  patientId: string,
): Promise<ActionResult<DiagnosisHistoryList>> {
  return run(() => withFreshSession((api) => api.getPatientDiagnosisHistory({ patientId })));
}

// ------------------------------------------------------------- prescriptions --

/**
 * Issues a prescription. **A correction passes `supersedesId`** — there is no edit.
 */
export async function issuePrescriptionAction(
  consultationId: string,
  body: CreatePrescriptionRequest,
): Promise<ActionResult<Prescription>> {
  return run(() => withFreshSession((api) => api.createPrescription({ consultationId, body })));
}

export async function uploadPrescriptionAction(
  consultationId: string,
  objectKey: string,
): Promise<ActionResult<Prescription>> {
  return run(() =>
    withFreshSession((api) => api.uploadPrescription({ consultationId, body: { objectKey } })),
  );
}

export async function consultationPrescriptionsAction(
  consultationId: string,
): Promise<ActionResult<PrescriptionList>> {
  return run(() =>
    withFreshSession((api) => api.listConsultationPrescriptions({ consultationId })),
  );
}

export async function myPrescriptionsAction(): Promise<ActionResult<PrescriptionList>> {
  return run(() => withFreshSession((api) => api.listMyPrescriptions({})));
}

/**
 * A short-lived signed URL for the prescription document.
 *
 * Fetched on demand rather than embedded in the page: a URL that admits its holder to a
 * prescription should not sit in server-rendered HTML that a browser caches.
 */
export async function prescriptionPdfAction(
  prescriptionId: string,
): Promise<ActionResult<SignedUrl>> {
  return run(() => withFreshSession((api) => api.getPrescriptionPdf({ prescriptionId })));
}
