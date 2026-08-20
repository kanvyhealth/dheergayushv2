import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, FilterQuery, Model, Types } from 'mongoose';
import { PinoLogger } from 'nestjs-pino';
import type {
  DoctorProfileChange as DoctorProfileChangeDto,
  DoctorProfileChangeFields as DoctorProfileChangeFieldsDto,
  DoctorProfileChangeList,
  DoctorProfileChangeStatus,
} from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { AuditService } from '../audit/audit.module';
import { UsersService } from '../users/users.service';
import {
  DoctorProfileChange,
  type DoctorProfileChangeDocument,
} from './doctor-profile-change.schema';
import { DoctorProfile, type DoctorProfileDocument } from './doctor-profile.schema';

/**
 * Which fields go through review.
 *
 * Everything a patient uses to choose a practitioner or agrees to pay. The test is not
 * "is this important" but "would a patient be surprised to find it had changed after
 * they chose": a specialisation, a registration number, a qualification, a fee, a
 * photo, a city. `bio`, `languages` and `isAcceptingPatients` are deliberately outside
 * it — see the note on `UpdateDoctorProfileRequest` in the contract.
 */
export const REVIEWABLE_FIELDS = [
  'name',
  'specialisations',
  'qualifications',
  'registrationNumber',
  'registrationCouncil',
  'city',
  'state',
  'experienceYears',
  'consultationFee',
  'photoObjectKey',
  'documents',
] as const;

const MAX_PAGE_SIZE = 100;

/**
 * The practitioner profile approval workflow.
 *
 * One mechanism for every reviewable field, replacing the single-field `pendingFeeChange`
 * it grew out of. Three properties hold:
 *
 * 1. **The approved profile is untouched while a request is open.** Patients keep
 *    seeing — and paying — the current values. There is no code path in this service
 *    that writes to `doctorProfiles` except `approve`.
 * 2. **One open request per practitioner**, enforced by a unique partial index rather
 *    than a check, so two submissions racing cannot leave an admin with two conflicting
 *    requests.
 * 3. **Approval is one transaction across two collections.** `name` lives on `users`
 *    and everything else on `doctorProfiles`; a half-applied change would leave a
 *    practitioner's profile disagreeing with the name printed on their prescriptions.
 */
@Injectable()
export class ProfileChangesService {
  constructor(
    @InjectModel(DoctorProfileChange.name)
    private readonly changes: Model<DoctorProfileChange>,
    @InjectModel(DoctorProfile.name)
    private readonly profiles: Model<DoctorProfile>,
    @InjectConnection() private readonly connection: Connection,
    private readonly users: UsersService,
    private readonly audit: AuditService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ProfileChangesService.name);
  }

  // ------------------------------------------------------------------ submit --

  async submit(
    profile: DoctorProfileDocument,
    submittedByUserId: Types.ObjectId,
    requested: DoctorProfileChangeFieldsDto,
  ): Promise<DoctorProfileChangeDto> {
    const trimmed = onlyReviewable(requested as unknown as Record<string, unknown>);

    if (Object.keys(trimmed).length === 0) {
      throw new AppException(
        ErrorCode.VALIDATION_FAILED,
        'A change request needs at least one field to change.',
        422,
      );
    }

    const fee = trimmed['consultationFee'];
    if (fee !== undefined) {
      // Paise, integer. The same guard the retired fee workflow had — a fee arriving as
      // rupees would undercharge every patient by a factor of a hundred.
      if (typeof fee !== 'number' || !Number.isInteger(fee) || fee < 0) {
        throw new AppException(
          ErrorCode.VALIDATION_FAILED,
          'A fee must be a whole number of paise.',
          422,
        );
      }
    }

    const currentName = await this.nameFor(profile.userId);
    const current = currentValuesFor(profile, currentName, Object.keys(trimmed));

    // Nothing actually different. Answered rather than queued: an admin's review time
    // is the scarce resource here, and "approve this change from X to X" wastes it.
    if (isNoop(trimmed, current)) {
      throw new AppException(
        ErrorCode.VALIDATION_FAILED,
        'Those values are already what is on your profile.',
        422,
      );
    }

    try {
      const created = await this.changes.create({
        doctorId: profile._id,
        submittedByUserId,
        status: 'pending',
        requested: trimmed,
        current,
      });

      await this.audit.record({
        actorId: submittedByUserId,
        actorRole: 'doctor',
        action: 'doctor.profile_change.submitted',
        entityType: 'doctor',
        entityId: profile._id,
        // The field names, not the values. A registration number is an identifier and
        // a fee is money; the audit row needs to say what was touched, not restate it.
        after: { fields: Object.keys(trimmed) },
      });

      return this.toDto(created, currentName);
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'You already have a change awaiting review. Wait for it to be reviewed, or ask an administrator to reject it.',
          409,
        );
      }
      throw error;
    }
  }

  // ----------------------------------------------------------------- approve --

  /**
   * Applies a change across `users` and `doctorProfiles` in one transaction.
   *
   * This is the only place in the codebase that writes a reviewable field. A doctor's
   * own `PATCH /doctors/me/profile` cannot reach any of them.
   */
  async approve(
    changeId: string,
    reviewerId: Types.ObjectId,
    note?: string,
  ): Promise<DoctorProfileChangeDto> {
    const change = await this.requirePending(changeId);

    const profile = await this.profiles.findById(change.doctorId);
    if (!profile) throw new AppException(ErrorCode.NOT_FOUND, 'No such practitioner.', 404);

    const requested = change.requested;

    await this.connection.transaction(async (session) => {
      const profilePatch: Record<string, unknown> = {};

      if (requested.specialisations !== undefined) {
        profilePatch['specialisations'] = requested.specialisations;
      }
      if (requested.qualifications !== undefined) {
        profilePatch['qualifications'] = requested.qualifications;
      }
      if (requested.registrationNumber !== undefined) {
        profilePatch['registrationNumber'] = requested.registrationNumber;
      }
      if (requested.registrationCouncil !== undefined) {
        profilePatch['registrationCouncil'] = requested.registrationCouncil;
      }
      if (requested.city !== undefined) profilePatch['city'] = requested.city;
      if (requested.state !== undefined) profilePatch['state'] = requested.state;
      if (requested.experienceYears !== undefined) {
        profilePatch['experienceYears'] = requested.experienceYears;
      }
      if (requested.consultationFee !== undefined) {
        profilePatch['consultationFee'] = requested.consultationFee;
      }
      if (requested.photoObjectKey !== undefined) {
        profilePatch['photoObjectKey'] = requested.photoObjectKey;
      }
      if (requested.documents !== undefined) {
        profilePatch['verification.documents'] = requested.documents;
      }

      if (Object.keys(profilePatch).length > 0) {
        await this.profiles
          .updateOne({ _id: change.doctorId }, { $set: profilePatch })
          .session(session);
      }

      // The name lives on `users`, which is why this is a transaction rather than a
      // save. A prescription snapshots the practitioner's name at issue, so a name
      // half-applied here would make the profile and the documents disagree.
      if (requested.name !== undefined) {
        await this.users.setName(change.doctorId, profile.userId, requested.name, session);
      }

      await this.changes
        .updateOne(
          { _id: change._id, status: 'pending' },
          {
            $set: {
              status: 'approved',
              reviewedByUserId: reviewerId,
              reviewedAt: new Date(),
              reviewerNote: note ?? null,
            },
          },
        )
        .session(session);
    });

    await this.audit.record({
      actorId: reviewerId,
      actorRole: 'admin',
      action: 'doctor.profile_change.approved',
      entityType: 'doctor',
      entityId: change.doctorId,
      before: { fields: Object.keys(toPlain(change.current)) },
      after: { fields: Object.keys(toPlain(requested)) },
    });

    this.logger.info(
      { doctorId: change.doctorId.toString(), changeId: change._id.toString() },
      'profile change approved',
    );

    return this.toDto(await this.reload(change._id), await this.nameFor(profile.userId));
  }

  // ------------------------------------------------------------------ reject --

  async reject(
    changeId: string,
    reviewerId: Types.ObjectId,
    note?: string,
  ): Promise<DoctorProfileChangeDto> {
    const change = await this.requirePending(changeId);

    /*
      Nothing is written to the profile. That is the point of a rejection: the approved
      values survive exactly as they were, and the patient-facing profile never knew a
      change had been requested at all.

      The request itself is kept, with the note, so the practitioner can read why, fix
      it and submit again — the unique index only covers `pending`, so a rejected row
      does not block the next attempt.
    */
    const updated = await this.changes.findOneAndUpdate(
      { _id: change._id, status: 'pending' },
      {
        $set: {
          status: 'rejected',
          reviewedByUserId: reviewerId,
          reviewedAt: new Date(),
          reviewerNote: note ?? null,
        },
      },
      { new: true },
    );

    if (!updated) {
      throw new AppException(ErrorCode.CONFLICT, 'That change has already been reviewed.', 409);
    }

    await this.audit.record({
      actorId: reviewerId,
      actorRole: 'admin',
      action: 'doctor.profile_change.rejected',
      entityType: 'doctor',
      entityId: change.doctorId,
      after: { fields: Object.keys(toPlain(change.requested)), ...(note ? { note } : {}) },
    });

    return this.toDto(updated, await this.nameForDoctor(change.doctorId));
  }

  // ------------------------------------------------------------------- reads --

  async listForDoctor(
    doctorId: Types.ObjectId,
    query: { page?: number; limit?: number },
  ): Promise<DoctorProfileChangeList> {
    return this.list({ doctorId }, query);
  }

  async adminList(query: {
    page?: number;
    limit?: number;
    status?: DoctorProfileChangeStatus;
  }): Promise<DoctorProfileChangeList> {
    return this.list(query.status ? { status: query.status } : {}, query);
  }

  /** The open request for a practitioner, if there is one. */
  async pendingFor(doctorId: Types.ObjectId): Promise<DoctorProfileChangeDto | null> {
    const change = await this.changes.findOne({ doctorId, status: 'pending' });
    if (!change) return null;

    return this.toDto(change, await this.nameForDoctor(doctorId));
  }

  /** Which of these practitioners have a request awaiting review. */
  async pendingDoctorIds(doctorIds: Types.ObjectId[]): Promise<Set<string>> {
    if (doctorIds.length === 0) return new Set();

    const rows = await this.changes
      .find({ doctorId: { $in: doctorIds }, status: 'pending' }, { doctorId: 1 })
      .lean();

    return new Set(rows.map((row) => row.doctorId.toString()));
  }

  async countPending(): Promise<number> {
    return this.changes.countDocuments({ status: 'pending' });
  }

  // ---------------------------------------------------------------- internal --

  private async list(
    filter: FilterQuery<DoctorProfileChange>,
    query: { page?: number; limit?: number },
  ): Promise<DoctorProfileChangeList> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, query.limit ?? 20));

    const [total, rows] = await Promise.all([
      this.changes.countDocuments(filter),
      this.changes
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    const names = await this.namesForDoctors(rows.map((row) => row.doctorId));

    return {
      data: rows.map((row) => this.toDto(row, names.get(row.doctorId.toString()) ?? '')),
      meta: { page, limit, total },
    };
  }

  private async requirePending(changeId: string): Promise<DoctorProfileChangeDocument> {
    if (!Types.ObjectId.isValid(changeId)) {
      throw new AppException(ErrorCode.NOT_FOUND, 'No such change request.', 404);
    }

    const change = await this.changes.findById(changeId);
    if (!change) throw new AppException(ErrorCode.NOT_FOUND, 'No such change request.', 404);

    if (change.status !== 'pending') {
      throw new AppException(
        ErrorCode.CONFLICT,
        `That change has already been ${change.status}.`,
        409,
        { status: change.status },
      );
    }

    return change;
  }

  private async reload(id: Types.ObjectId): Promise<DoctorProfileChangeDocument> {
    const fresh = await this.changes.findById(id);
    if (!fresh) throw new AppException(ErrorCode.NOT_FOUND, 'No such change request.', 404);
    return fresh;
  }

  private async nameFor(userId: Types.ObjectId): Promise<string> {
    return (await this.users.namesFor([userId])).get(userId.toString()) ?? '';
  }

  private async nameForDoctor(doctorId: Types.ObjectId): Promise<string> {
    return (await this.namesForDoctors([doctorId])).get(doctorId.toString()) ?? '';
  }

  /** Doctor profile ids → display names, in two queries rather than two per row. */
  private async namesForDoctors(
    doctorIds: Types.ObjectId[],
  ): Promise<Map<string, string>> {
    const unique = [...new Set(doctorIds.map((id) => id.toString()))];
    if (unique.length === 0) return new Map();

    const profiles = await this.profiles
      .find({ _id: { $in: unique.map((id) => new Types.ObjectId(id)) } }, { userId: 1 })
      .lean();

    const byUser = await this.users.namesFor(profiles.map((profile) => profile.userId));

    return new Map(
      profiles.map((profile) => [
        profile._id.toString(),
        byUser.get(profile.userId.toString()) ?? '',
      ]),
    );
  }

  private toDto(
    record: DoctorProfileChangeDocument,
    doctorName: string,
  ): DoctorProfileChangeDto {
    return {
      id: record._id.toString(),
      doctorId: record.doctorId.toString(),
      doctorName,
      status: record.status,
      requested: toPlain(record.requested) as DoctorProfileChangeFieldsDto,
      current: toPlain(record.current) as DoctorProfileChangeFieldsDto,
      reviewerNote: record.reviewerNote,
      reviewedAt: record.reviewedAt?.toISOString() ?? null,
      createdAt: (record.get('createdAt') as Date).toISOString(),
    };
  }
}

// ------------------------------------------------------------------ helpers --

/**
 * Drops anything that is not reviewable.
 *
 * An allowlist rather than a blocklist: a field added to the request schema later is
 * *not* silently applied without review, which is the direction that fails safe.
 */
export function onlyReviewable(
  input: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};

  for (const field of REVIEWABLE_FIELDS) {
    if (input[field] !== undefined) out[field] = input[field];
  }

  return out;
}

/** The approved values for exactly the fields being changed, for the diff. */
export function currentValuesFor(
  profile: DoctorProfileDocument,
  name: string,
  fields: readonly string[],
): Record<string, unknown> {
  const all: Record<string, unknown> = {
    name,
    specialisations: profile.specialisations,
    qualifications: profile.qualifications,
    registrationNumber: profile.registrationNumber,
    registrationCouncil: profile.registrationCouncil,
    city: profile.city,
    state: profile.state,
    experienceYears: profile.experienceYears,
    consultationFee: profile.consultationFee,
    photoObjectKey: profile.photoObjectKey,
    documents: profile.verification.documents,
  };

  const out: Record<string, unknown> = {};
  for (const field of fields) {
    if (all[field] !== undefined) out[field] = all[field];
  }

  return out;
}

/** Would approving this change anything? */
export function isNoop(
  requested: Record<string, unknown>,
  current: Record<string, unknown>,
): boolean {
  return Object.entries(requested).every(
    ([key, value]) => JSON.stringify(value) === JSON.stringify(current[key]),
  );
}

/** Mongoose subdocument → a plain object with the undefined keys gone. */
function toPlain(value: unknown): Record<string, unknown> {
  const source =
    value && typeof (value as { toObject?: unknown }).toObject === 'function'
      ? (value as { toObject: () => Record<string, unknown> }).toObject()
      : ((value ?? {}) as Record<string, unknown>);

  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(source)) {
    if (key === '_id' || key === '__v' || entry === undefined) continue;
    out[key] = entry;
  }

  return out;
}

function isDuplicateKey(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000;
}
