import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { PinoLogger } from 'nestjs-pino';
import type { MedicalReport as MedicalReportDto, RegisterReportRequest } from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { UploadsService } from '../uploads/uploads.service';
import { ConsultationsService, type Actor } from '../consultations/consultations.service';
import { MedicalReport, type MedicalReportDocument } from './medical-report.schema';
import { SNIFF_BYTES, sniffMime } from './sniff-mime';

/** Phase 7, task 2. Beyond this the doctor is scrolling, not reading. */
export const MAX_REPORTS_PER_CONSULTATION = 5;

/**
 * Medical reports: registering them, and deciding who may look.
 *
 * **The access rule is the reason this service exists**, and it is stated once, in
 * `assertMayRead`:
 *
 *   - a patient may read their own reports;
 *   - a doctor may read a report **only** if it is attached to a consultation they are
 *     a party to;
 *   - an admin may read, and it is audited.
 *
 * A doctor holding a report id is not enough, and neither is a doctor who has treated
 * that patient before — an old consultation does not license reading a report the
 * patient attached to a different doctor's call. `e2e/phase-07.spec.ts` proves the
 * second-doctor case explicitly, because it is the one that looks fine in every
 * hand-test done by a single account.
 *
 * The URL is minted per read and lives two minutes. Storing a URL on the record — which
 * is what `docs/data-model.md` sketches — would mean either a value that rots when the
 * signature expires, or a permanent unauthenticated link to somebody's blood report.
 */
@Injectable()
export class ReportsService {
  constructor(
    @InjectModel(MedicalReport.name)
    private readonly reports: Model<MedicalReport>,
    private readonly uploads: UploadsService,
    private readonly consultations: ConsultationsService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ReportsService.name);
  }

  /**
   * Turns an uploaded object into a record.
   *
   * Three things are checked here that the signed PUT could not:
   *
   * 1. **The key belongs to this caller.** `uploads/sign` builds keys as
   *    `reports/{userId}/{uuid}`, so a key naming somebody else's folder is a caller
   *    trying to adopt another patient's file as their own.
   * 2. **The bytes are what they claim to be.** Sniffed from the object itself. The
   *    signature pinned the *declared* content type; nothing had looked at the file.
   * 3. **The size is the stored size.** Read from storage, never from the request —
   *    a client-supplied number is a client-supplied number.
   */
  async register(
    patientId: Types.ObjectId,
    uploaderId: Types.ObjectId,
    body: RegisterReportRequest,
  ): Promise<MedicalReportDto> {
    if (!this.uploads.isConfigured()) {
      throw new AppException(
        ErrorCode.DEPENDENCY_UNAVAILABLE,
        'File storage is not configured on this environment.',
        503,
      );
    }

    if (!this.uploads.ownsKey(uploaderId, 'medical_report', body.objectKey)) {
      // Deliberately the same answer as a key that does not exist. Confirming that
      // `reports/{someone-else}/{uuid}` is a real object is an oracle.
      throw new AppException(ErrorCode.NOT_FOUND, 'No such upload.', 404);
    }

    const consultationId = body.consultationId
      ? await this.assertOwnConsultation(body.consultationId, patientId)
      : null;

    if (consultationId) await this.assertRoomForOneMore(consultationId);

    const stored = await this.stat(body.objectKey);
    const rule = this.uploads.ruleFor('medical_report');

    if (stored.sizeBytes > rule.maxSizeBytes) {
      // The signature pinned Content-Length, so this should be unreachable. It is
      // here because "should be unreachable" is not a guarantee about somebody else's
      // storage service, and the file is already sitting in the bucket by now.
      throw this.rejection(body.objectKey, 'over the size limit');
    }

    const head = await this.uploads.readObjectHead(body.objectKey, SNIFF_BYTES);
    const actual = sniffMime(head);

    if (!actual || !rule.contentTypes.includes(actual)) {
      throw this.rejection(body.objectKey, 'not a supported document or image');
    }

    const created = await this.reports.create({
      patientId,
      consultationId,
      objectKey: body.objectKey,
      fileName: body.fileName,
      // What it *is*, not what it was called.
      mimeType: actual,
      sizeBytes: stored.sizeBytes,
      uploadedBy: uploaderId,
    });

    // The name is the patient's own text and could carry anything; the id is enough.
    this.logger.info(
      { reportId: created._id.toString(), mimeType: actual, sizeBytes: stored.sizeBytes },
      'medical report registered',
    );

    return this.toDto(created, null);
  }

  /** Everything this patient has, newest first, with fresh signed URLs. */
  async listForPatient(patientId: Types.ObjectId): Promise<MedicalReportDto[]> {
    const rows = await this.reports.find({ patientId }).sort({ createdAt: -1 });
    return this.withUrls(rows);
  }

  /**
   * The reports attached to one consultation — the in-call viewer's query.
   *
   * Authorisation is delegated to `ConsultationsService.get`, which answers 404 to
   * anybody who is not a party. That is the single definition of "party to a
   * consultation" in the codebase; re-implementing the comparison here would be a
   * second copy of the rule, and the copy is the one that goes stale.
   */
  async listForConsultation(
    consultationId: string,
    actor: Actor,
  ): Promise<MedicalReportDto[]> {
    await this.consultations.get(consultationId, actor);

    const rows = await this.reports
      .find({ consultationId: new Types.ObjectId(consultationId) })
      .sort({ createdAt: 1 });

    return this.withUrls(rows);
  }

  /**
   * The reports on a given set of consultations.
   *
   * For the patient-context panel, and **the caller must have already established that
   * it may read every one of those consultations** — this method does not check, which
   * is why it is not reachable from a controller.
   *
   * `PatientContextService` passes only the consultations the viewing practitioner was
   * a party to, deliberately narrower than the diagnoses and prescriptions on the same
   * screen. Those are a clinician's findings, written to be read by the next clinician.
   * A report is a *file the patient uploaded to a particular call* — a scan, a lab
   * result, sometimes a photograph — and the rule in `assertMayRead` is that a doctor's
   * licence to open one comes from that consultation and nothing else. Widening it here
   * because a neighbouring panel is cross-doctor would quietly overturn that rule from
   * the outside.
   */
  async listForConsultationIds(
    consultationIds: readonly Types.ObjectId[],
  ): Promise<MedicalReportDto[]> {
    if (consultationIds.length === 0) return [];

    const rows = await this.reports
      .find({ consultationId: { $in: consultationIds } })
      .sort({ createdAt: -1 });

    return this.withUrls(rows);
  }

  /** One report, if the caller may see it. */
  async getForActor(reportId: string, actor: Actor): Promise<MedicalReportDto> {
    const report = await this.requireById(reportId);
    await this.assertMayRead(report, actor);

    return this.toDto(report, await this.uploads.signedReadUrl(report.objectKey));
  }

  /**
   * The rule, in one place.
   *
   * A doctor's licence to read is derived from the consultation the report is attached
   * to — not from the patient, and not from having treated them before. A report with
   * no consultation is the patient's private record and no doctor may read it at all
   * until the patient attaches it to a call.
   */
  private async assertMayRead(report: MedicalReportDocument, actor: Actor): Promise<void> {
    if (actor.role === 'admin') return;

    if (actor.role === 'patient') {
      if (report.patientId.equals(actor.userId)) return;
      throw notFound();
    }

    if (actor.role === 'doctor') {
      if (!report.consultationId) throw notFound();

      try {
        // Throws 404 unless this doctor is a party to that exact consultation.
        await this.consultations.get(report.consultationId.toString(), actor);
        return;
      } catch {
        throw notFound();
      }
    }

    throw notFound();
  }

  /** At most five per consultation (task 2). */
  private async assertRoomForOneMore(consultationId: Types.ObjectId): Promise<void> {
    const existing = await this.reports.countDocuments({ consultationId });

    if (existing >= MAX_REPORTS_PER_CONSULTATION) {
      throw new AppException(
        ErrorCode.VALIDATION_FAILED,
        `You can attach at most ${MAX_REPORTS_PER_CONSULTATION} reports to a consultation. ` +
          'Remove one before adding another.',
        422,
        { limit: MAX_REPORTS_PER_CONSULTATION, attached: existing },
      );
    }
  }

  private async assertOwnConsultation(
    consultationId: string,
    patientId: Types.ObjectId,
  ): Promise<Types.ObjectId> {
    await this.consultations.get(consultationId, { userId: patientId, role: 'patient' });
    return new Types.ObjectId(consultationId);
  }

  private async stat(objectKey: string): Promise<{ sizeBytes: number }> {
    try {
      return await this.uploads.statObject(objectKey);
    } catch {
      // The client asked us to record an object that is not there — an abandoned
      // upload, or a guessed key.
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'That upload could not be found. Please try uploading the file again.',
        404,
      );
    }
  }

  /**
   * Builds the refusal for a file whose bytes are not what they claimed.
   *
   * Returns the exception for the caller to `throw` rather than throwing itself, so
   * TypeScript narrows at the call site — `throw helper()` is understood to end the
   * branch, `await helper()` is not reliably.
   */
  private rejection(objectKey: string, why: string): AppException {
    this.logger.warn({ objectKey, why }, 'rejected an uploaded file');

    return new AppException(
      ErrorCode.VALIDATION_FAILED,
      `That file is ${why}. Please upload a PDF or a photo.`,
      422,
    );
  }

  private async withUrls(rows: MedicalReportDocument[]): Promise<MedicalReportDto[]> {
    // Signed in parallel: a consultation with five reports would otherwise be five
    // sequential signings, and signing is pure CPU.
    const urls = await Promise.all(
      rows.map((row) => this.uploads.signedReadUrl(row.objectKey).catch(() => null)),
    );

    return rows.map((row, index) => this.toDto(row, urls[index] ?? null));
  }

  private async requireById(reportId: string): Promise<MedicalReportDocument> {
    if (!Types.ObjectId.isValid(reportId)) throw notFound();

    const report = await this.reports.findById(reportId);
    if (!report) throw notFound();

    return report;
  }

  private toDto(report: MedicalReportDocument, fileUrl: string | null): MedicalReportDto {
    return {
      id: report._id.toString(),
      patientId: report.patientId.toString(),
      ...(report.consultationId ? { consultationId: report.consultationId.toString() } : {}),
      // Minted for this response and gone in two minutes. Never stored.
      fileUrl,
      fileName: report.fileName,
      mimeType: report.mimeType,
      sizeBytes: report.sizeBytes,
      createdAt: (report.get('createdAt') as Date).toISOString(),
    };
  }
}

/**
 * 404, never 403.
 *
 * A 403 confirms the report exists, which turns this endpoint into a way to enumerate
 * how many medical records the platform holds — and, given the key format, whose.
 */
function notFound(): AppException {
  return new AppException(ErrorCode.NOT_FOUND, 'No such report.', 404);
}
