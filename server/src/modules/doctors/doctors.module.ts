import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { UploadsModule } from '../uploads/uploads.module';
import { UsersModule } from '../users/users.module';
import { AvailabilityService } from './availability.service';
import { DoctorAvailability, DoctorAvailabilitySchema } from './doctor-availability.schema';
import { DoctorPresence, DoctorPresenceSchema } from './doctor-presence.schema';
import {
  DoctorProfileChange,
  DoctorProfileChangeSchema,
} from './doctor-profile-change.schema';
import { DoctorProfile, DoctorProfileSchema } from './doctor-profile.schema';
import { DoctorsController } from './doctors.controller';
import { DoctorsService } from './doctors.service';
import { PresenceService } from './presence.service';
import { ProfileChangesService } from './profile-changes.service';
import { PublicDoctorsController } from './public-doctors.controller';

/**
 * Doctors: profiles, availability, presence, and the approval workflow in front of
 * everything a patient sees.
 *
 * `UsersModule` is imported for two reasons now. A doctor's *name* lives on `users`,
 * not on the profile, and reading it goes through `UsersService` rather than the model
 * (rule 1 and the cross-module convention in CLAUDE.md) — duplicating the name onto the
 * profile would make a name correction a two-collection write, which is how v1's data
 * drifted. And approving a name change *writes* it there, inside the same transaction
 * that writes the profile.
 *
 * `UploadsModule` because a practitioner's photo and verification documents are object
 * keys in a private bucket: every read mints a short-TTL signed URL rather than storing
 * one.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: DoctorProfile.name, schema: DoctorProfileSchema },
      { name: DoctorProfileChange.name, schema: DoctorProfileChangeSchema },
      { name: DoctorAvailability.name, schema: DoctorAvailabilitySchema },
      { name: DoctorPresence.name, schema: DoctorPresenceSchema },
    ]),
    UsersModule,
    UploadsModule,
  ],
  controllers: [DoctorsController, PublicDoctorsController],
  providers: [DoctorsService, AvailabilityService, PresenceService, ProfileChangesService],
  exports: [
    DoctorsService,
    AvailabilityService,
    PresenceService,
    ProfileChangesService,
    MongooseModule,
  ],
})
export class DoctorsModule {}
