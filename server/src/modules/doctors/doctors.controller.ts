import { Controller, Get, HttpCode, Patch, Post, Put, Query } from '@nestjs/common';
import {
  doctorAvailabilityInputSchema,
  doctorProfileChangeFieldsSchema,
  presenceUpdateRequestSchema,
  updateDoctorProfileRequestSchema,
} from '@dheergayush/contracts/schemas';
import type {
  DoctorAvailability,
  DoctorAvailabilityInput,
  DoctorPresence,
  DoctorProfile,
  DoctorProfileChange,
  DoctorProfileChangeFields,
  DoctorProfileChangeList,
  PresenceUpdateRequest,
  UpdateDoctorProfileRequest,
} from '@dheergayush/contracts';
import type { Types } from 'mongoose';

import { ZodBody } from '../../common/zod.decorators';
import { CurrentUserId, Roles } from '../auth/auth.decorators';
import { AvailabilityService } from './availability.service';
import { DoctorsService } from './doctors.service';
import { PresenceService } from './presence.service';
import { ProfileChangesService } from './profile-changes.service';

/**
 * The practitioner's own portal.
 *
 * `@Roles('doctor')` at the class level, and no endpoint takes a doctor id — the
 * profile is resolved from the access token. That is what makes horizontal access
 * control structural: there is no parameter for one doctor to point at another.
 */
@Roles('doctor')
@Controller('doctors/me')
export class DoctorsController {
  constructor(
    private readonly doctors: DoctorsService,
    private readonly availability: AvailabilityService,
    private readonly presence: PresenceService,
    private readonly profileChanges: ProfileChangesService,
  ) {}

  @Get('profile')
  async getProfile(@CurrentUserId() userId: Types.ObjectId): Promise<DoctorProfile> {
    const profile = await this.doctors.requireProfileByUserId(userId);
    const dto =
      (await this.doctors.findProfileByUserId(userId)) ?? this.doctors.toDto(profile);

    // Whether something is awaiting review, so the profile screen can say so rather
    // than letting a practitioner wonder why their edit has not appeared.
    const pending = await this.profileChanges.pendingFor(profile._id);
    return { ...dto, hasPendingChange: pending !== null };
  }

  /**
   * The immediate edits only.
   *
   * A fee, a specialisation or a registration number sent here is **not** applied and
   * not queued — the request schema has no field for it, so Zod strips it before this
   * method runs. Those go through `POST profile-changes` below.
   */
  @Patch('profile')
  updateProfile(
    @CurrentUserId() userId: Types.ObjectId,
    @ZodBody(updateDoctorProfileRequestSchema) body: UpdateDoctorProfileRequest,
  ): Promise<DoctorProfile> {
    return this.doctors.updateOwnProfile(userId, body);
  }

  // ------------------------------------------------------- profile changes --

  /**
   * Requests a change to reviewable information.
   *
   * Answers 201 with a *pending* record. Nothing a patient sees has moved — that is the
   * whole feature, and the reason this is a separate endpoint rather than a flag on the
   * PATCH above.
   */
  @Post('profile-changes')
  @HttpCode(201)
  async submitProfileChange(
    @CurrentUserId() userId: Types.ObjectId,
    @ZodBody(doctorProfileChangeFieldsSchema) body: DoctorProfileChangeFields,
  ): Promise<DoctorProfileChange> {
    const profile = await this.doctors.requireProfileByUserId(userId);
    return this.profileChanges.submit(profile, userId, body);
  }

  /** The practitioner's own request history, including rejections and their reasons. */
  @Get('profile-changes')
  async listProfileChanges(
    @CurrentUserId() userId: Types.ObjectId,
    @Query() query: Record<string, string | undefined>,
  ): Promise<DoctorProfileChangeList> {
    const profile = await this.doctors.requireProfileByUserId(userId);

    return this.profileChanges.listForDoctor(profile._id, {
      page: Number(query['page']) || undefined,
      limit: Number(query['limit']) || undefined,
    });
  }

  @Get('availability')
  async getAvailability(@CurrentUserId() userId: Types.ObjectId): Promise<DoctorAvailability> {
    const profile = await this.doctors.requireProfileByUserId(userId);
    return this.availability.get(profile._id);
  }

  /** PUT, not PATCH: a week of hours is edited as a unit. */
  @Put('availability')
  async setAvailability(
    @CurrentUserId() userId: Types.ObjectId,
    @ZodBody(doctorAvailabilityInputSchema) body: DoctorAvailabilityInput,
  ): Promise<DoctorAvailability> {
    const profile = await this.doctors.requireProfileByUserId(userId);
    return this.availability.replace(profile._id, body);
  }

  /**
   * The manual status toggle — the REST equivalent of the presence half of the socket
   * contract (CLAUDE.md rule 3: a socket event never changes state).
   *
   * An absent `manualOverride` **clears** it, handing the decision back to the
   * schedule and the heartbeat. `?? null` rather than leaving it undefined, because
   * `$set: { manualOverride: undefined }` is a no-op in Mongo and would silently make
   * "follow my hours" do nothing.
   */
  @Put('presence')
  async setPresence(
    @CurrentUserId() userId: Types.ObjectId,
    @ZodBody(presenceUpdateRequestSchema) body: PresenceUpdateRequest,
  ): Promise<DoctorPresence> {
    const profile = await this.doctors.requireProfileByUserId(userId);
    return this.presence.setManualOverride(profile._id, body.manualOverride ?? null);
  }

  @Get('presence')
  async getPresence(@CurrentUserId() userId: Types.ObjectId): Promise<DoctorPresence> {
    const profile = await this.doctors.requireProfileByUserId(userId);
    return this.presence.presenceFor(profile._id);
  }
}
