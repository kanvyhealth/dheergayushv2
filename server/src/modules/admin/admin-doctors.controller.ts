import { Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import {
  adminCreateDoctorRequestSchema,
  adminUpdateDoctorRequestSchema,
  reviewProfileChangeRequestSchema,
} from '@dheergayush/contracts/schemas';
import type {
  AdminCreateDoctorRequest,
  AdminDoctorDetail,
  AdminUpdateDoctorRequest,
  DoctorList,
  DoctorProfile,
  DoctorProfileChange,
  DoctorProfileChangeList,
  DoctorProfileChangeStatus,
  PayoutDetailsFull,
  ReviewProfileChangeRequest,
  VerificationStatus,
} from '@dheergayush/contracts';
import type { Types } from 'mongoose';

import { ZodBody } from '../../common/zod.decorators';
import { CurrentUserId, Roles } from '../auth/auth.decorators';
import { DoctorsService } from '../doctors/doctors.service';
import { ProfileChangesService } from '../doctors/profile-changes.service';
import { AdminDoctorsService } from './admin-doctors.service';

const VERIFICATION_STATUSES: readonly VerificationStatus[] = ['pending', 'verified', 'rejected'];

/**
 * Doctor administration: verification, the profile-change queue, and payout details.
 *
 * Doctors do not self-register on the web today — see `build/PROGRESS.md` and the
 * blocked F5 note. An AYUSH registration number is a claim that a human has to check
 * against the council's register, and until the mobile authentication model is settled
 * the account is created here.
 *
 * `@Roles('admin')` at the class level rather than per method — a route added here is
 * admin-only by default, which is the direction that fails safe.
 */
@Roles('admin')
@Controller('admin')
export class AdminDoctorsController {
  constructor(
    private readonly doctors: DoctorsService,
    private readonly detail: AdminDoctorsService,
    private readonly profileChanges: ProfileChangesService,
  ) {}

  // ------------------------------------------------------------- registry --

  @Get('doctors')
  list(@Query() query: Record<string, string | undefined>): Promise<DoctorList> {
    const status = query['verificationStatus'];

    return this.doctors.adminList({
      page: Number(query['page']) || undefined,
      limit: Number(query['limit']) || undefined,
      ...(status && (VERIFICATION_STATUSES as readonly string[]).includes(status)
        ? { verificationStatus: status as VerificationStatus }
        : {}),
      ...(query['q'] ? { q: query['q'] } : {}),
    });
  }

  @Post('doctors')
  @HttpCode(201)
  create(
    @ZodBody(adminCreateDoctorRequestSchema) body: AdminCreateDoctorRequest,
  ): Promise<DoctorProfile> {
    return this.doctors.adminCreate(body);
  }

  /**
   * Everything needed to verify a registration, in one payload.
   *
   * Documents arrive as short-TTL signed URLs minted for this request. Payout details
   * arrive **masked** — the plaintext is a separate, audited endpoint, so opening a
   * registration to check a certificate does not also read somebody's bank account.
   */
  @Get('doctors/:doctorId')
  getDoctor(@Param('doctorId') doctorId: string): Promise<AdminDoctorDetail> {
    return this.detail.detail(doctorId);
  }

  /** The verification workflow, and account suspension. */
  @Patch('doctors/:doctorId')
  update(
    @CurrentUserId() reviewerId: Types.ObjectId,
    @Param('doctorId') doctorId: string,
    @ZodBody(adminUpdateDoctorRequestSchema) body: AdminUpdateDoctorRequest,
  ): Promise<DoctorProfile> {
    return this.doctors.adminUpdate(doctorId, reviewerId, body);
  }

  /**
   * The decrypted payout details, and the audit row that goes with them.
   *
   * The service writes the audit entry itself rather than trusting this handler to —
   * the reveal and the trace are one operation, and a future caller cannot get one
   * without the other.
   */
  @Get('doctors/:doctorId/payout-details')
  payoutDetails(
    @CurrentUserId() adminId: Types.ObjectId,
    @Param('doctorId') doctorId: string,
  ): Promise<PayoutDetailsFull> {
    return this.detail.revealPayoutDetails(doctorId, adminId);
  }

  // ------------------------------------------------- profile change queue --

  @Get('profile-changes')
  listChanges(
    @Query() query: Record<string, string | undefined>,
  ): Promise<DoctorProfileChangeList> {
    return this.profileChanges.adminList({
      page: Number(query['page']) || undefined,
      limit: Number(query['limit']) || undefined,
      ...(query['status']
        ? { status: query['status'] as DoctorProfileChangeStatus }
        : {}),
    });
  }

  /**
   * Applies a requested change.
   *
   * 200, not 201 — nothing is created, an existing request is resolved. The same
   * reasoning as `force-end` on the consultations controller.
   */
  @Post('profile-changes/:changeId/approve')
  @HttpCode(200)
  approveChange(
    @CurrentUserId() reviewerId: Types.ObjectId,
    @Param('changeId') changeId: string,
    @ZodBody(reviewProfileChangeRequestSchema) body: ReviewProfileChangeRequest,
  ): Promise<DoctorProfileChange> {
    return this.profileChanges.approve(changeId, reviewerId, body.note);
  }

  @Post('profile-changes/:changeId/reject')
  @HttpCode(200)
  rejectChange(
    @CurrentUserId() reviewerId: Types.ObjectId,
    @Param('changeId') changeId: string,
    @ZodBody(reviewProfileChangeRequestSchema) body: ReviewProfileChangeRequest,
  ): Promise<DoctorProfileChange> {
    return this.profileChanges.reject(changeId, reviewerId, body.note);
  }
}
