import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { UploadsModule } from '../uploads/uploads.module';
import { AdminLandingController, PublicLandingController } from './landing.controller';
import {
  LandingBanner,
  LandingBannerSchema,
  LandingSection,
  LandingSectionSchema,
} from './landing.schema';
import { LandingService } from './landing.service';

/**
 * Admin-configurable landing-page content: campaign banners and section overrides.
 *
 * `UploadsModule` because banner artwork and section media are object keys in the
 * private bucket — the same one holding medical reports — so every read mints a
 * short-TTL signed URL rather than storing one. A seeded absolute URL passes straight
 * through, which is what lets the demo data render without S3 credentials.
 *
 * Nothing else is imported. The landing page's *copy* stays in `next-intl` message
 * files; this module only overrides it, so there is no dependency on anything that
 * knows about doctors, products or consultations.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: LandingBanner.name, schema: LandingBannerSchema },
      { name: LandingSection.name, schema: LandingSectionSchema },
    ]),
    UploadsModule,
  ],
  controllers: [PublicLandingController, AdminLandingController],
  providers: [LandingService],
})
export class LandingModule {}
