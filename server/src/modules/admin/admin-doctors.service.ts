import { Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import type {
  AdminDoctorDetail,
  DoctorDocument as DoctorDocumentDto,
  PayoutDetailsFull,
} from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { AvailabilityService } from '../doctors/availability.service';
import { DoctorsService } from '../doctors/doctors.service';
import { ProfileChangesService } from '../doctors/profile-changes.service';
import { PayoutDetailsService } from '../payouts/payout-details.service';
import { UploadsService } from '../uploads/uploads.service';
import { UsersService } from '../users/users.service';

/**
 * The one screen where a practitioner's whole registration is assembled.
 *
 * It exists as a service rather than a fat controller because it joins five owners —
 * the profile, the user record, availability, the change queue and payout details —
 * and each of those is read through the service that owns it (CLAUDE.md conventions).
 * Nothing here reaches into another module's model.
 *
 * **Everything sensitive is minted or masked at this boundary.** Verification documents
 * become short-TTL signed URLs; payout details come back masked, because checking a
 * degree certificate should not also decrypt somebody's bank account. The plaintext is
 * a separate, audited call the admin has to make deliberately.
 */
@Injectable()
export class AdminDoctorsService {
  constructor(
    private readonly doctors: DoctorsService,
    private readonly users: UsersService,
    private readonly availability: AvailabilityService,
    private readonly profileChanges: ProfileChangesService,
    private readonly payoutDetails: PayoutDetailsService,
    private readonly uploads: UploadsService,
  ) {}

  async detail(doctorId: string): Promise<AdminDoctorDetail> {
    const profile = await this.doctors.requireProfile(doctorId);
    const user = await this.users.rawById(profile.userId);

    if (!user) {
      throw new AppException(ErrorCode.NOT_FOUND, 'No such practitioner.', 404);
    }

    const [photoUrl, documents, availability, pendingChange, payout] = await Promise.all([
      this.doctors.signPhoto(profile),
      this.signDocuments(profile.verification.documents),
      this.availability.get(profile._id),
      this.profileChanges.pendingFor(profile._id),
      this.payoutDetails.summary(profile._id),
    ]);

    return {
      doctor: this.doctors.decorate(profile, user.name, undefined, {
        photoUrl,
        hasPendingChange: pendingChange !== null,
      }),
      email: user.email,
      /*
        The practitioner's phone, on an admin screen only.

        It is how support reaches a Vaidya whose call is failing, so withholding it here
        would be privacy theatre that costs a patient their consultation. It appears
        nowhere else — not on the public profile, not in the doctor list, not in a
        patient-facing payload — and `logging/redact.ts` keeps it out of every log line.
      */
      phone: user.phone,
      documents,
      payoutDetails: payout,
      consents: {
        privacyAcceptedAt: user.consentedAt?.toISOString() ?? null,
        privacyVersion: user.consentPolicyVersion,
        termsAcceptedAt: user.termsAcceptedAt?.toISOString() ?? null,
        termsVersion: user.termsVersion,
      },
      availability,
      verificationNote: profile.verification.note,
      ...(pendingChange ? { pendingChange } : {}),
    };
  }

  async revealPayoutDetails(
    doctorId: string,
    adminId: Types.ObjectId,
  ): Promise<PayoutDetailsFull> {
    const profile = await this.doctors.requireProfile(doctorId);
    return this.payoutDetails.revealForAdmin(profile._id, adminId);
  }

  /**
   * Object keys → signed URLs.
   *
   * A failure resolves to `null` rather than throwing: one unreadable document should
   * render as a broken row an admin can chase, not 500 the whole verification screen
   * and block every other registration in the queue.
   */
  private async signDocuments(
    documents: readonly {
      objectKey: string;
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      label: string | null;
      uploadedAt: Date;
    }[],
  ): Promise<DoctorDocumentDto[]> {
    return Promise.all(
      documents.map(async (document) => ({
        objectKey: document.objectKey,
        url: await this.uploads.resolveUrl(document.objectKey),
        fileName: document.fileName,
        mimeType: document.mimeType,
        sizeBytes: document.sizeBytes,
        label: document.label,
        uploadedAt: document.uploadedAt.toISOString(),
      })),
    );
  }
}
