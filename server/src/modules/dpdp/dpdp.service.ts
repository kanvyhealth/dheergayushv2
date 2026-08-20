import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import { PinoLogger } from 'nestjs-pino';
import type {
  DataExport,
  DataExportFile,
  DeletionRequest as DeletionRequestDto,
} from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { AuditService } from '../audit/audit.module';
import { ConsultationsService, type Actor } from '../consultations/consultations.service';
import { PrescriptionsService } from '../clinical/prescriptions.service';
import { ReportsService } from '../clinical/reports.service';
import { MedicationService } from '../medication/medication.service';
import { NotificationsService } from '../notifications/notifications.service';
import { OrdersService } from '../store/orders.service';
import { UsersService } from '../users/users.service';
import { User, type UserDocument } from '../users/user.schema';
import {
  DeletionRequest,
  type DeletionRequestDocument,
} from './deletion-request.schema';
import { CONSENT_POLICY_VERSION, RETENTION_NOTICE } from './retention';

/**
 * How many pages of each collection the export will walk.
 *
 * The listing methods cap a page at 50 and the export needs all of it, so it pages. The
 * cap is a backstop against an account with an implausible history holding a request
 * open for minutes; 40 pages is 2000 records of each kind, far beyond any real patient.
 * When it bites, the export says so rather than silently returning a prefix.
 */
const MAX_EXPORT_PAGES = 40;

/**
 * DPDP Act 2023 rights: access, erasure, and demonstrable consent (phase 10, task 13).
 *
 * The policy this implements is written down in `docs/data-retention.md`. Read that
 * first — the interesting decisions are legal, not technical, and the main one is that
 * an erasure request cannot simply delete: the Telemedicine Practice Guidelines require
 * the prescribing doctor to keep consultation and prescription records, and tax law
 * requires the invoices.
 *
 * So erasure means **erase the person, keep the record, sever the link between them**.
 */
@Injectable()
export class DpdpService {
  constructor(
    @InjectModel(DeletionRequest.name)
    private readonly requests: Model<DeletionRequest>,
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectConnection() private readonly connection: Connection,
    private readonly usersService: UsersService,
    private readonly consultations: ConsultationsService,
    private readonly prescriptions: PrescriptionsService,
    private readonly reports: ReportsService,
    private readonly orders: OrdersService,
    private readonly notifications: NotificationsService,
    private readonly medication: MedicationService,
    private readonly audit: AuditService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(DpdpService.name);
  }

  // ── access ───────────────────────────────────────────────────────────────

  /**
   * Everything held about one person.
   *
   * Assembled **through the owning services**, never by reading their collections. That
   * is the module boundary rule from CLAUDE.md, and here it earns its keep twice over: a
   * module that later stores something new about a patient exports it automatically, and
   * the export cannot accidentally publish an internal field the DTO deliberately omits.
   */
  async exportFor(userId: Types.ObjectId): Promise<DataExport> {
    const user = await this.usersService.requireById(userId);
    const actor: Actor = { userId, role: user.role };

    const [
      profile,
      addresses,
      consultations,
      prescriptions,
      reports,
      orders,
      notifications,
      medicineReminders,
      doses,
    ] = await Promise.all([
      this.usersService.getProfile(userId),
      this.usersService.listAddresses(userId),
      this.allPages((page) => this.consultations.listForPatient(userId, { page, limit: 50 })),
      this.allPages((page) => this.prescriptions.listForPatient(userId, { page, limit: 50 })),
      this.reports.listForPatient(userId),
      this.allPages((page) => this.orders.listForUser(userId, { page, limit: 50 })),
      this.allPages((page) => this.notifications.list(userId, { page, limit: 50 })),
      // Through the owning module, never its models — which is also what keeps this
      // export self-maintaining as those documents grow fields.
      this.medication.listRemindersForExport(userId),
      this.medication.listDosesForExport(userId),
    ]);

    const files = await this.exportFiles(prescriptions, reports, actor);

    return {
      generatedAt: new Date().toISOString(),
      retentionNotice: RETENTION_NOTICE,
      // `getProfile` returns the same DTO `/me/profile` does, so what the patient
      // downloads matches what the app showed them.
      profile,
      addresses,
      consent: {
        consentedAt: user.consentedAt ? user.consentedAt.toISOString() : null,
        policyVersion: user.consentedAt ? (user.consentPolicyVersion ?? null) : null,
      },
      consultations,
      prescriptions,
      reports,
      orders,
      notifications,
      medicineReminders,
      doses,
      files,
    };
  }

  /**
   * Download links for the documents, rather than the documents themselves.
   *
   * Inlining a scanned report as base64 would make a single response tens of megabytes
   * and put medical images into whatever proxy, buffer or log sits between here and the
   * patient. A signed URL expires; a body does not.
   *
   * A file whose URL cannot be minted is **omitted, not fatal**. One prescription whose
   * PDF render failed must not deny the patient their entire export — the record itself
   * is already in the `prescriptions` section either way.
   */
  private async exportFiles(
    prescriptions: DataExport['prescriptions'],
    reports: DataExport['reports'],
    actor: Actor,
  ): Promise<DataExportFile[]> {
    const files: DataExportFile[] = [];

    for (const prescription of prescriptions) {
      try {
        const { url, expiresAt } = await this.prescriptions.fileUrl(prescription.id, actor);

        files.push({
          kind: 'prescription',
          // No diagnosis in the label — a filename is the one part of a document that
          // ends up in a downloads folder, a backup index and a support screenshot.
          label: `Prescription ${prescription.id}`,
          // Optional on the DTO, always set in practice. Falling back to the export's
          // own clock is better than omitting the file over a missing timestamp.
          createdAt: prescription.createdAt ?? new Date().toISOString(),
          downloadUrl: url,
          expiresAt,
        });
      } catch {
        continue;
      }
    }

    for (const report of reports) {
      // `ReportsService.listForPatient` already attaches a signed URL to each row.
      if (!report.fileUrl) continue;

      files.push({
        kind: 'report',
        // The name the patient uploaded it under — the only label they will recognise.
        label: report.fileName,
        createdAt: report.createdAt,
        downloadUrl: report.fileUrl,
        // The reports service signs for the same 120 seconds the prescriptions do.
        expiresAt: new Date(Date.now() + 120_000).toISOString(),
      });
    }

    return files;
  }

  /** Walks a paginated listing to the end, or to the backstop. */
  private async allPages<T>(
    fetch: (page: number) => Promise<{ data: T[]; total: number }>,
  ): Promise<T[]> {
    const collected: T[] = [];

    for (let page = 1; page <= MAX_EXPORT_PAGES; page += 1) {
      const { data, total } = await fetch(page);
      collected.push(...data);

      if (collected.length >= total || data.length === 0) return collected;
    }

    this.logger.warn(
      { collected: collected.length },
      'data export hit the page backstop — the export is incomplete',
    );

    return collected;
  }

  // ── erasure ──────────────────────────────────────────────────────────────

  async openRequestFor(userId: Types.ObjectId): Promise<DeletionRequestDto | undefined> {
    const found = await this.requests.findOne({ userId, status: 'pending' });
    return found ? toDto(found) : undefined;
  }

  /**
   * Records a request. Does not erase.
   *
   * Refused while something is in flight — see `assertNothingInFlight`.
   */
  async requestDeletion(
    userId: Types.ObjectId,
    input: { confirm: boolean; reason?: string },
  ): Promise<DeletionRequestDto> {
    if (input.confirm !== true) {
      throw new AppException(
        ErrorCode.BAD_REQUEST,
        'Please confirm that you want your account erased.',
        400,
      );
    }

    await this.assertNothingInFlight(userId);

    try {
      const created = await this.requests.create({
        userId,
        status: 'pending',
        reason: input.reason ?? null,
        requestedAt: new Date(),
      });

      await this.audit.record({
        actorId: userId,
        actorRole: 'patient',
        action: 'dpdp.deletion.requested',
        entityType: 'user',
        entityId: userId,
        // No reason text in the audit row: it is the patient's free prose and may say
        // anything at all about their health.
        after: { status: 'pending', hasReason: Boolean(input.reason) },
      });

      return toDto(created);
    } catch (error) {
      if (isDuplicateKey(error)) {
        // The unique partial index caught a second tap. The right answer is the request
        // that already exists, not an error about an index.
        const existing = await this.requests.findOne({ userId, status: 'pending' });
        if (existing) return toDto(existing);
      }

      throw error;
    }
  }

  async cancelRequest(userId: Types.ObjectId): Promise<void> {
    const result = await this.requests.deleteOne({ userId, status: 'pending' });

    if (result.deletedCount === 0) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'You have no erasure request to withdraw.',
        404,
      );
    }

    await this.audit.record({
      actorId: userId,
      actorRole: 'patient',
      action: 'dpdp.deletion.withdrawn',
      entityType: 'user',
      entityId: userId,
    });
  }

  /**
   * Practical refusals, not legal ones.
   *
   * Erasing a patient mid-consultation strands the doctor in a call with nobody
   * identifiable on the other end; erasing one mid-delivery means a parcel that cannot
   * be re-routed and a customer who cannot be told. Both resolve themselves within days,
   * so the answer is "not yet", with the reason.
   */
  private async assertNothingInFlight(userId: Types.ObjectId): Promise<void> {
    const [consultations, orders] = await Promise.all([
      this.consultations.listForPatient(userId, { limit: 50 }),
      this.orders.listForUser(userId, { limit: 50 }),
    ]);

    const liveConsultation = consultations.data.some((c) =>
      ['pending_payment', 'awaiting_doctor', 'ringing', 'accepted', 'in_call'].includes(c.status),
    );

    if (liveConsultation) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'You have a consultation that has not finished. Please request erasure once it is complete.',
        409,
      );
    }

    const liveOrder = orders.data.some((o) =>
      ['pending_payment', 'confirmed', 'packed', 'shipped', 'out_for_delivery'].includes(o.status),
    );

    if (liveOrder) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'You have an order in progress. Please request erasure once it has been delivered or cancelled.',
        409,
      );
    }
  }

  // ── admin ────────────────────────────────────────────────────────────────

  async listRequests(options: {
    page?: number;
    limit?: number;
    status?: 'pending' | 'completed' | 'rejected';
  }): Promise<{ items: DeletionRequestDto[]; page: number; limit: number; total: number }> {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(50, Math.max(1, options.limit ?? 20));
    const filter = options.status ? { status: options.status } : {};

    const [total, rows] = await Promise.all([
      this.requests.countDocuments(filter),
      this.requests
        .find(filter)
        .sort({ requestedAt: 1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    return { items: rows.map(toDto), page, limit, total };
  }

  async action(
    requestId: string,
    admin: Types.ObjectId,
    input: { action: 'complete' | 'reject'; rejectionReason?: string },
  ): Promise<DeletionRequestDto> {
    if (!Types.ObjectId.isValid(requestId)) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Erasure request not found.', 404);
    }

    const request = await this.requests.findOne({
      _id: new Types.ObjectId(requestId),
      status: 'pending',
    });

    if (!request) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Erasure request not found.', 404);
    }

    if (input.action === 'reject') {
      if (!input.rejectionReason?.trim()) {
        throw new AppException(
          ErrorCode.BAD_REQUEST,
          'A rejection needs a reason — the patient is shown it.',
          400,
        );
      }

      request.status = 'rejected';
      request.rejectionReason = input.rejectionReason.trim();
      request.actionedAt = new Date();
      request.actionedBy = admin;
      await request.save();

      await this.audit.record({
        actorId: admin,
        actorRole: 'admin',
        action: 'dpdp.deletion.rejected',
        entityType: 'user',
        entityId: request.userId,
        before: { status: 'pending' },
        after: { status: 'rejected' },
      });

      return toDto(request);
    }

    return this.erase(request, admin);
  }

  /**
   * The erasure itself.
   *
   * **One transaction.** A half-erased account — contact details gone, addresses still
   * there, request still open — is worse than either outcome, because nobody can tell by
   * looking whether it was done.
   *
   * The `firebaseUid` is overwritten with a tombstone rather than cleared: it is
   * `required` and `unique`, and clearing every erased account to the same empty string
   * would make the second erasure fail on a duplicate key. Same for `phone`. The
   * tombstone carries the user's own id, so it is unique by construction and carries no
   * information about the person.
   */
  private async erase(
    request: DeletionRequestDocument,
    admin: Types.ObjectId,
  ): Promise<DeletionRequestDto> {
    const session = await this.connection.startSession();

    try {
      await session.withTransaction(async () => {
        const user = await this.users.findById(request.userId).session(session);

        if (!user) {
          throw new AppException(ErrorCode.NOT_FOUND, 'The account no longer exists.', 404);
        }

        const before = summarise(user);
        const tombstone = `erased:${user._id.toString()}`;

        user.firebaseUid = tombstone;
        user.phone = tombstone;
        user.name = 'Erased account';
        user.email = null;
        user.gender = null;
        user.dateOfBirth = null;
        user.addresses.splice(0, user.addresses.length);
        user.notificationPreferences = {};
        user.status = 'suspended';
        user._deleted = true;

        // `consentedAt` is deliberately kept. It is the evidence that we were entitled
        // to hold what we are erasing, and DPDP requires consent to be demonstrable —
        // destroying it would leave us unable to show compliance with the Act that
        // prompted the erasure. See docs/data-retention.md.

        await user.save({ session });

        /*
          Medicine reminders and dose logs, hard-deleted **inside** the transaction.

          Unlike the device tokens released below, these hold health data — what somebody
          was taking and when — and there is no statutory basis to keep them: they are the
          patient's own record about themselves, not a practitioner's record about a
          patient. A partial erasure that left a year of dose history behind is precisely
          the failure this transaction exists to prevent, so it cannot be done outside it.
        */
        await this.medication.eraseFor(user._id, session);

        request.status = 'completed';
        request.actionedAt = new Date();
        request.actionedBy = admin;
        await request.save({ session });

        await this.audit.record(
          {
            actorId: admin,
            actorRole: 'admin',
            action: 'dpdp.deletion.completed',
            entityType: 'user',
            entityId: user._id,
            before,
            after: summarise(user),
          },
          session,
        );
      });
    } finally {
      await session.endSession();
    }

    // Outside the transaction: the device tokens live in their own collection and
    // removing them is idempotent, so a retry after a partial failure is harmless.
    // Doing it inside would add a second collection to the transaction for no gain.
    await this.usersService.releaseAllDeviceTokens(request.userId);

    this.logger.info({ userId: request.userId.toString() }, 'account erased on request');

    return toDto(request);
  }
}

/**
 * What goes in the audit row.
 *
 * **Whether a field had a value, not what the value was.** An audit entry saying
 * `phone: '+919000000005'` would preserve, in an append-only collection we cannot delete
 * from, exactly the data the patient asked us to erase — the erasure would create the
 * leak. Presence is enough to prove what was done.
 */
function summarise(user: UserDocument): Record<string, unknown> {
  return {
    hadPhone: Boolean(user.phone) && !user.phone.startsWith('erased:'),
    hadEmail: Boolean(user.email),
    hadDateOfBirth: Boolean(user.dateOfBirth),
    addressCount: user.addresses.length,
    status: user.status,
    deleted: user._deleted,
  };
}

function toDto(request: DeletionRequestDocument): DeletionRequestDto {
  return {
    id: request._id.toString(),
    status: request.status,
    reason: request.reason,
    requestedAt: request.requestedAt.toISOString(),
    actionedAt: request.actionedAt ? request.actionedAt.toISOString() : null,
    rejectionReason: request.rejectionReason,
    retentionNotice: RETENTION_NOTICE,
  };
}

function isDuplicateKey(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000;
}

export { CONSENT_POLICY_VERSION };
