import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
import type {
  AdminCreateDoctorRequest,
  AdminUpdateDoctorRequest,
  DoctorList,
  DoctorProfile as DoctorProfileDto,
  DoctorSort,
  PublicDoctorDetail,
  UpdateDoctorProfileRequest,
  VerificationStatus,
} from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { UploadsService } from '../uploads/uploads.service';
import { UsersService } from '../users/users.service';
import { AvailabilityService } from './availability.service';
import { DoctorProfile, type DoctorProfileDocument } from './doctor-profile.schema';
import { PresenceService } from './presence.service';

export interface DoctorSearchQuery {
  page?: number;
  limit?: number;
  specialisation?: string;
  language?: string;
  city?: string;
  state?: string;
  minFee?: number;
  maxFee?: number;
  availableNow?: boolean;
  sort?: DoctorSort;
}

const MAX_PAGE_SIZE = 50;

/**
 * Doctor profiles: the owning service.
 *
 * Every other module reads a doctor through here rather than through the model
 * (CLAUDE.md conventions). Two rules in this file are worth reading before changing
 * anything:
 *
 * 1. **`consultationFee` is never written by a doctor.** A fee change lands in
 *    `pendingFeeChange` and only an admin approval moves it across. A patient who saw
 *    one price and was charged another is a refund and a regulator's question.
 * 2. **Only verified doctors are publicly visible.** An unverified registration number
 *    must not reach a patient (Telemedicine Practice Guidelines 2020), and the filter
 *    is in the query rather than a `.filter()` afterwards, so the page counts are right.
 */
@Injectable()
export class DoctorsService {
  constructor(
    @InjectModel(DoctorProfile.name)
    private readonly profiles: Model<DoctorProfile>,
    private readonly users: UsersService,
    private readonly presence: PresenceService,
    private readonly availability: AvailabilityService,
    // Photos and verification documents are object keys in a private bucket; every
    // read mints a short-TTL signed URL rather than storing one.
    private readonly uploads: UploadsService,
  ) {}

  // -------------------------------------------------- reads for other modules --

  /**
   * A doctor account is unusable until an admin has verified the registration.
   *
   * Absent profile counts as not verified. An account with the doctor role and no
   * profile is a half-finished admin creation, and the safe reading of "I cannot tell"
   * is "no".
   */
  async isVerified(userId: Types.ObjectId): Promise<boolean> {
    const profile = await this.profiles
      .findOne({ userId }, { 'verification.status': 1 })
      .lean();

    return profile?.verification?.status === 'verified';
  }

  async findProfileByUserId(userId: Types.ObjectId): Promise<DoctorProfileDto | undefined> {
    const profile = await this.profiles.findOne({ userId });
    if (!profile) return undefined;

    return this.decorate(profile, await this.nameFor(profile.userId), undefined, {
      photoUrl: await this.signPhoto(profile),
    });
  }

  /** Every profile id, for reporting screens that iterate practitioners. */
  async allProfileIds(): Promise<Types.ObjectId[]> {
    const rows = await this.profiles.find({}, { _id: 1 }).lean();
    return rows.map((row) => row._id);
  }

  /**
   * The profile document by its id, for modules that need the fields a DTO does not
   * carry — `userId` and the live `consultationFee` at booking time.
   *
   * Still through the service rather than by importing the model elsewhere (CLAUDE.md
   * conventions): the storage stays this module's business, and a caller that needs a
   * new field asks here rather than reaching past it.
   */
  async rawProfile(doctorId: string): Promise<DoctorProfileDocument | null> {
    if (!Types.ObjectId.isValid(doctorId)) return null;
    return this.profiles.findById(doctorId);
  }

  /** The profile id for a signed-in doctor. Everything doctor-facing keys off this. */
  async requireProfileByUserId(userId: Types.ObjectId): Promise<DoctorProfileDocument> {
    const profile = await this.profiles.findOne({ userId });
    if (!profile) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'No practitioner profile exists for this account.',
        404,
      );
    }
    return profile;
  }

  // ------------------------------------------------------------------ public --

  /**
   * The public doctor list.
   *
   * `availableNow` is applied **after** the database query, because effective presence
   * is computed rather than stored and there is nothing in Mongo to filter on. That
   * makes it the one filter whose page counts are computed in memory, and the
   * alternative — storing the effective status so it could be indexed — is precisely
   * the denormalisation that rule 1 forbids and that v1 died of.
   */
  async search(query: DoctorSearchQuery): Promise<DoctorList> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, query.limit ?? 20));

    const filter: FilterQuery<DoctorProfile> = { 'verification.status': 'verified' };

    if (query.specialisation) filter['specialisations'] = query.specialisation;
    if (query.language) filter['languages'] = query.language;
    // Case-insensitive exact match: patients type "kochi", the data says "Kochi".
    // Anchored and escaped, so a city name cannot smuggle in a pattern.
    if (query.city) filter['city'] = new RegExp(`^${escapeRegExp(query.city)}$`, 'i');
    if (query.state) filter['state'] = new RegExp(`^${escapeRegExp(query.state)}$`, 'i');

    if (query.minFee !== undefined || query.maxFee !== undefined) {
      filter['consultationFee'] = {
        ...(query.minFee !== undefined ? { $gte: query.minFee } : {}),
        ...(query.maxFee !== undefined ? { $lte: query.maxFee } : {}),
      };
    }

    const total = await this.profiles.countDocuments(filter);

    // `availableNow` needs every candidate in hand before it can page, since presence
    // is not in the query. Capped so a filter cannot pull the whole collection.
    const skip = query.availableNow ? 0 : (page - 1) * limit;
    const take = query.availableNow ? Math.min(Math.max(total, 1), 200) : limit;

    const rows = await this.profiles
      .find(filter)
      .sort(sortFor(query.sort))
      .skip(skip)
      .limit(take);

    const [names, statuses, photos] = await Promise.all([
      this.users.namesFor(rows.map((row) => row.userId)),
      this.presence.statusesFor(rows.map((row) => row._id)),
      this.signPhotos(rows),
    ]);

    let data = rows.map((row) =>
      this.decorate(row, names.get(row.userId.toString()) ?? '', statuses.get(row._id.toString()), {
        photoUrl: photos.get(row._id.toString()) ?? null,
      }),
    );
    let effectiveTotal = total;

    if (query.availableNow) {
      data = data.filter((doctor) => doctor.presence === 'available');
      effectiveTotal = data.length;
      data = data.slice((page - 1) * limit, (page - 1) * limit + limit);
    }

    return {
      data,
      meta: { page, limit, total: effectiveTotal },
    };
  }

  async publicDetail(doctorId: string): Promise<PublicDoctorDetail> {
    const profile = await this.requireVerified(doctorId);

    const [name, status, nextSlots, photoUrl] = await Promise.all([
      this.nameFor(profile.userId),
      this.presence.statusFor(profile._id),
      this.availability.nextSlots(profile._id),
      this.signPhoto(profile),
    ]);

    /*
      **No reviews here.** They live at `GET /doctors/{id}/reviews`, paginated.

      Embedding them looked convenient and produced a module cycle three edges long:
      reviews must write the doctor's rating, so ReviewsModule imports DoctorsModule
      (via ConsultationsModule), and DoctorsModule importing ReviewsModule back closes
      the loop. `forwardRef` only fixes a direct two-module cycle; this one is longer,
      and Nest refuses to boot.

      The page loses nothing: it is a server component, so it fetches both endpoints in
      parallel on the server and both land in the HTML a crawler sees.
    */
    return {
      doctor: this.decorate(profile, name, status, { photoUrl }),
      nextSlots,
    };
  }

  /**
   * Writes a recomputed rating onto the profile.
   *
   * The reviews module owns *what* the rating is; this module owns the profile document
   * it lives on, and a cross-module model import is what CLAUDE.md forbids. `updateOne`
   * rather than a load-modify-save so a concurrent presence or fee write on the same
   * document is not clobbered by a stale copy.
   */
  async setRating(
    doctorId: Types.ObjectId,
    rating: { average: number; count: number },
  ): Promise<void> {
    await this.profiles.updateOne(
      { _id: doctorId },
      { $set: { 'rating.average': rating.average, 'rating.count': rating.count } },
    );
  }

  private async requireVerified(doctorId: string): Promise<DoctorProfileDocument> {
    if (!Types.ObjectId.isValid(doctorId)) {
      throw new AppException(ErrorCode.NOT_FOUND, 'No such practitioner.', 404);
    }

    const profile = await this.profiles.findById(doctorId);

    // The same 404 for "does not exist" and "not verified yet". A distinct 403 would
    // let anyone enumerate which registrations are pending review.
    if (!profile || profile.verification.status !== 'verified') {
      throw new AppException(ErrorCode.NOT_FOUND, 'No such practitioner.', 404);
    }

    return profile;
  }

  // -------------------------------------------------------- the doctor's own --

  /**
   * The doctor's own edits — the ones that take effect immediately.
   *
   * Deliberately narrow, and narrower than it used to be. Specialisations, the fee, the
   * registration number, the photo and the location all left this method when the
   * profile-change workflow replaced `pendingFeeChange`: they are what a patient chooses
   * a practitioner on and agrees to pay, and none of them may reach a patient without a
   * human having looked. They go through `POST /doctors/me/profile-changes`.
   *
   * What remains is operational — prose, languages, and whether they are taking new
   * patients. There is no path from here to a reviewable field: `REVIEWABLE_FIELDS` is
   * an allowlist on the other side, and this method simply has no branch for them.
   */
  async updateOwnProfile(
    userId: Types.ObjectId,
    patch: UpdateDoctorProfileRequest,
  ): Promise<DoctorProfileDto> {
    const profile = await this.requireProfileByUserId(userId);

    if (patch.bio !== undefined) profile.bio = patch.bio;
    if (patch.languages !== undefined) profile.languages = patch.languages;
    if (patch.isAcceptingPatients !== undefined) {
      profile.isAcceptingPatients = patch.isAcceptingPatients;
    }

    await profile.save();

    // The toggle feeds `resolvePresence`, so turning it off has to reach watchers now
    // rather than at the next sweep.
    if (patch.isAcceptingPatients !== undefined) {
      await this.presence.republish(profile._id);
    }

    return this.decorate(profile, await this.nameFor(profile.userId));
  }

  /** How many registrations are waiting on a human. The dashboard tile. */
  async countByVerificationStatus(status: VerificationStatus): Promise<number> {
    return this.profiles.countDocuments({ 'verification.status': status });
  }

  /**
   * Display names keyed by **doctor profile id**, for the analytics screen.
   *
   * `UsersService.namesFor` is keyed by user id, and an aggregation over consultations
   * groups by `doctorId`, which is the profile. Two hops rather than one, because the
   * name lives on `users` and duplicating it onto the profile is what rule 1 forbids.
   */
  async namesForProfiles(profileIds: Types.ObjectId[]): Promise<Map<string, string>> {
    if (profileIds.length === 0) return new Map();

    const rows = await this.profiles
      .find({ _id: { $in: profileIds } }, { userId: 1 })
      .lean();

    const namesByUser = await this.users.namesFor(rows.map((row) => row.userId));

    return new Map(
      rows.map((row) => [row._id.toString(), namesByUser.get(row.userId.toString()) ?? 'Unknown']),
    );
  }

  // ------------------------------------------------------------------- admin --

  async adminList(query: {
    page?: number;
    limit?: number;
    verificationStatus?: VerificationStatus;
    q?: string;
  }): Promise<DoctorList> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, query.limit ?? 20));

    const filter: FilterQuery<DoctorProfile> = {};
    if (query.verificationStatus) filter['verification.status'] = query.verificationStatus;
    if (query.q) {
      const pattern = new RegExp(escapeRegExp(query.q), 'i');
      filter['$or'] = [{ registrationNumber: pattern }, { city: pattern }];
    }

    const [total, rows] = await Promise.all([
      this.profiles.countDocuments(filter),
      this.profiles
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    const [names, photos] = await Promise.all([
      this.users.namesFor(rows.map((row) => row.userId)),
      this.signPhotos(rows),
    ]);

    return {
      data: rows.map((row) =>
        this.decorate(row, names.get(row.userId.toString()) ?? '', undefined, {
          photoUrl: photos.get(row._id.toString()) ?? null,
        }),
      ),
      meta: { page, limit, total },
    };
  }

  /**
   * Admin-created doctors (phase 4, task 2).
   *
   * Two records, and the profile starts `pending`: an AYUSH registration number is a
   * claim until somebody checks it, and `AuthService` already refuses a session to a
   * doctor whose profile is not verified. So creating the account does not, on its
   * own, let anybody consult.
   */
  async adminCreate(input: AdminCreateDoctorRequest): Promise<DoctorProfileDto> {
    const existing = await this.profiles.findOne({
      registrationNumber: input.registrationNumber,
    });

    if (existing) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'That registration number is already on file.',
        409,
      );
    }

    const user = await this.users.createDoctorAccount({
      name: input.name,
      phone: input.phone,
      email: input.email ?? null,
    });

    const profile = await this.profiles.create({
      userId: user._id,
      registrationNumber: input.registrationNumber,
      registrationCouncil: input.registrationCouncil,
      qualifications: input.qualifications ?? [],
      specialisations: input.specialisations ?? [],
      languages: input.languages ?? [],
      experienceYears: input.experienceYears ?? 0,
      city: input.city ?? '',
      state: input.state ?? '',
      consultationFee: input.consultationFee,
      verification: { status: 'pending', documents: [], reviewedBy: null, note: null },
    });

    return this.decorate(profile, user.name);
  }

  /**
   * Public practitioner application. Profile starts `pending` and stays off the
   * public list until an admin verifies the AYUSH number (set later on the profile).
   */
  async registerApplication(input: {
    name: string;
    phone: string;
    email: string;
    passwordHash: string;
    consentPolicyVersion: string;
    termsVersion?: string;
    bio?: string;
    qualifications?: string[];
    specialisations?: string[];
    languages?: string[];
    experienceYears?: number;
    city?: string;
    state?: string;
    consultationFee: number;
    photoObjectKey?: string | null;
    documents?: Array<{
      objectKey: string;
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      label?: string;
    }>;
  }): Promise<DoctorProfileDto> {
    const user = await this.users.createSelfRegisteredDoctorAccount({
      name: input.name,
      phone: input.phone,
      email: input.email,
      passwordHash: input.passwordHash,
      consentPolicyVersion: input.consentPolicyVersion,
      ...(input.termsVersion ? { termsVersion: input.termsVersion } : {}),
    });

    // Placeholder until an admin records the real AYUSH number on verification.
    // Unique with the user id so two pending applicants never collide.
    const registrationNumber = `pending:${user._id.toString()}`;

    const profile = await this.profiles.create({
      userId: user._id,
      registrationNumber,
      registrationCouncil: '',
      bio: input.bio?.trim() ?? '',
      qualifications: input.qualifications ?? [],
      specialisations: input.specialisations ?? [],
      languages: input.languages ?? [],
      experienceYears: input.experienceYears ?? 0,
      city: input.city ?? '',
      state: input.state ?? '',
      consultationFee: input.consultationFee,
      photoObjectKey: input.photoObjectKey ?? null,
      verification: {
        status: 'pending',
        documents: (input.documents ?? []).map((document) => ({
          objectKey: document.objectKey,
          fileName: document.fileName,
          mimeType: document.mimeType,
          sizeBytes: document.sizeBytes,
          label: document.label ?? null,
          uploadedAt: new Date(),
        })),
        reviewedBy: null,
        note: null,
      },
    });

    return this.decorate(profile, user.name);
  }

  /** Verification workflow: `pending → verified | rejected`, with a reviewer note. */
  async adminUpdate(
    doctorId: string,
    reviewerId: Types.ObjectId,
    patch: AdminUpdateDoctorRequest,
  ): Promise<DoctorProfileDto> {
    const profile = await this.requireProfile(doctorId);

    if (patch.verificationStatus) {
      profile.verification.status = patch.verificationStatus;
      profile.verification.reviewedBy = reviewerId;
    }
    if (patch.note !== undefined) profile.verification.note = patch.note ?? null;

    if (patch.registrationNumber !== undefined) {
      const nextNumber = patch.registrationNumber.trim();
      if (nextNumber !== profile.registrationNumber) {
        const clash = await this.profiles.findOne({
          registrationNumber: nextNumber,
          _id: { $ne: profile._id },
        });
        if (clash) {
          throw new AppException(
            ErrorCode.CONFLICT,
            'That registration number is already on file.',
            409,
          );
        }
        profile.registrationNumber = nextNumber;
      }
    }
    if (patch.registrationCouncil !== undefined) {
      profile.registrationCouncil = patch.registrationCouncil.trim();
    }

    if (patch.verificationStatus === 'verified' && profile.registrationNumber.startsWith('pending:')) {
      throw new AppException(
        ErrorCode.VALIDATION_FAILED,
        'Set the AYUSH registration number before verifying this practitioner.',
        422,
      );
    }

    await profile.save();

    if (patch.userStatus) await this.users.setStatus(profile.userId, patch.userStatus);

    return this.decorate(profile, await this.nameFor(profile.userId));
  }

  /*
    `approveFeeChange` and `rejectFeeChange` were here.

    A fee change is now one kind of `DoctorProfileChange` and is approved by
    `ProfileChangesService.approve`, which is the only code path in the platform that
    writes `consultationFee`. The property the old pair guaranteed still holds — a fee a
    patient saw is the fee they are charged until an admin says otherwise — it is just
    guaranteed for every reviewable field rather than for one.
  */

  /** The profile document by id. Used by the admin surface and the change workflow. */
  async requireProfile(doctorId: string): Promise<DoctorProfileDocument> {
    if (!Types.ObjectId.isValid(doctorId)) {
      throw new AppException(ErrorCode.NOT_FOUND, 'No such practitioner.', 404);
    }

    const profile = await this.profiles.findById(doctorId);
    if (!profile) throw new AppException(ErrorCode.NOT_FOUND, 'No such practitioner.', 404);
    return profile;
  }

  private async nameFor(userId: Types.ObjectId): Promise<string> {
    return (await this.users.namesFor([userId])).get(userId.toString()) ?? '';
  }

  // --------------------------------------------------------------------- DTO --

  /**
   * Mongoose document → the wire shape generated from `openapi.yaml`.
   *
   * Field by field, not a spread: `verification.documents` holds the URLs of a
   * practitioner's identity papers and `verification.reviewedBy` names an admin.
   * Neither belongs in a public payload, and a spread publishes both the day somebody
   * adds a field to the schema.
   */
  decorate(
    profile: DoctorProfileDocument,
    name = '',
    presence?: DoctorProfileDto['presence'],
    extras?: { photoUrl?: string | null; hasPendingChange?: boolean },
  ): DoctorProfileDto {
    return {
      id: profile._id.toString(),
      userId: profile.userId.toString(),
      name,
      registrationNumber: profile.registrationNumber,
      registrationCouncil: profile.registrationCouncil,
      qualifications: profile.qualifications,
      specialisations: profile.specialisations,
      languages: profile.languages,
      experienceYears: profile.experienceYears,
      bio: profile.bio,
      /*
        A signed URL, not the stored value.

        The bucket is private — it holds medical reports — so the stored `photoObjectKey`
        is useless to a browser on its own. Passed in by the caller rather than minted
        here, because signing is async and this mapper is called inside `.map()` over a
        page of results; `signPhotos` below does the whole page in one pass.
      */
      photoUrl: extras?.photoUrl ?? null,
      city: profile.city,
      state: profile.state,
      consultationFee: profile.consultationFee,
      slotMinutes: profile.slotMinutes,
      verificationStatus: profile.verification.status,
      rating: { average: profile.rating.average, count: profile.rating.count },
      isAcceptingPatients: profile.isAcceptingPatients,
      ...(presence ? { presence } : {}),
      ...(extras?.hasPendingChange === undefined
        ? {}
        : { hasPendingChange: extras.hasPendingChange }),
    };
  }

  /**
   * Object keys → signed URLs for a page of profiles, in one pass.
   *
   * Failures resolve to `null` rather than throwing: a profile whose photo cannot be
   * signed should render without a photo, not 500 the doctor list.
   */
  async signPhotos(
    profiles: readonly DoctorProfileDocument[],
  ): Promise<Map<string, string | null>> {
    const entries = await Promise.all(
      profiles.map(async (profile) => {
        const url = await this.uploads.resolveUrl(profile.photoObjectKey, 3_600);
        return [profile._id.toString(), url] as const;
      }),
    );

    return new Map(entries);
  }

  /** One profile's signed photo URL. */
  async signPhoto(profile: DoctorProfileDocument): Promise<string | null> {
    return (await this.signPhotos([profile])).get(profile._id.toString()) ?? null;
  }

  /** Kept for callers that already hold the doctor's name. */
  toDto(profile: DoctorProfileDocument, name = ''): DoctorProfileDto {
    return this.decorate(profile, name);
  }
}

function sortFor(sort: DoctorSort | undefined): Record<string, 1 | -1> {
  switch (sort) {
    case 'fee_asc':
      return { consultationFee: 1 };
    case 'fee_desc':
      return { consultationFee: -1 };
    case 'experience':
      return { experienceYears: -1 };
    case 'rating':
    default:
      // Rating first, then experience: two doctors with no reviews yet should not be
      // ordered by whatever Mongo happens to return.
      return { 'rating.average': -1, experienceYears: -1 };
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
