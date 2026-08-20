import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  landingBannerInputSchema,
  landingSectionInputSchema,
} from '@dheergayush/contracts/schemas';
import type {
  Acknowledgement,
  LandingBanner,
  LandingBannerInput,
  LandingBannerList,
  LandingContent,
  LandingSection,
  LandingSectionInput,
  LandingSectionKey,
  LandingSectionList,
} from '@dheergayush/contracts';
import type { Types } from 'mongoose';

import { ZodBody } from '../../common/zod.decorators';
import { CurrentUserId, Public, Roles } from '../auth/auth.decorators';
import { LandingService } from './landing.service';

/**
 * What the landing page reads.
 *
 * **Public and unauthenticated**, like the catalogue — this is the page search engines
 * and first-time visitors see, and a login wall in front of the hero image would be
 * absurd. Only live banners come back; an expired campaign is not merely hidden by CSS.
 */
@Controller('public')
export class PublicLandingController {
  constructor(private readonly landing: LandingService) {}

  @Public()
  @Get('landing-content')
  content(): Promise<LandingContent> {
    return this.landing.content();
  }
}

/**
 * Banner and landing-section administration.
 *
 * `@Roles('admin')` at the class level. Everything here is audited — promotional copy
 * on the front page is a public statement by the company, and "who put that there"
 * should have an answer.
 */
@Roles('admin')
@Controller('admin')
export class AdminLandingController {
  constructor(private readonly landing: LandingService) {}

  // ----------------------------------------------------------------- banners --

  @Get('banners')
  listBanners(
    @Query() query: Record<string, string | undefined>,
  ): Promise<LandingBannerList> {
    return this.landing.adminListBanners({
      page: Number(query['page']) || undefined,
      limit: Number(query['limit']) || undefined,
    });
  }

  @Post('banners')
  @HttpCode(201)
  createBanner(
    @CurrentUserId() adminId: Types.ObjectId,
    @ZodBody(landingBannerInputSchema) body: LandingBannerInput,
  ): Promise<LandingBanner> {
    return this.landing.createBanner(body, adminId);
  }

  @Patch('banners/:bannerId')
  updateBanner(
    @CurrentUserId() adminId: Types.ObjectId,
    @Param('bannerId') bannerId: string,
    @ZodBody(landingBannerInputSchema) body: LandingBannerInput,
  ): Promise<LandingBanner> {
    return this.landing.updateBanner(bannerId, body, adminId);
  }

  @Delete('banners/:bannerId')
  async deleteBanner(
    @CurrentUserId() adminId: Types.ObjectId,
    @Param('bannerId') bannerId: string,
  ): Promise<Acknowledgement> {
    await this.landing.deleteBanner(bannerId, adminId);
    return { ok: true };
  }

  // ---------------------------------------------------------------- sections --

  @Get('landing-sections')
  listSections(): Promise<LandingSectionList> {
    return this.landing.adminListSections();
  }

  /**
   * PUT, not PATCH: a section is edited as a whole.
   *
   * A `null` field clears that override and returns the surface to the built-in copy in
   * the message files, which is why the body's fields are nullable rather than merely
   * optional — "remove this heading" and "leave this heading alone" are different
   * instructions and the API has to be able to tell them apart.
   */
  @Put('landing-sections/:sectionKey')
  updateSection(
    @CurrentUserId() adminId: Types.ObjectId,
    @Param('sectionKey') sectionKey: string,
    @ZodBody(landingSectionInputSchema) body: LandingSectionInput,
  ): Promise<LandingSection> {
    return this.landing.updateSection(sectionKey as LandingSectionKey, body, adminId);
  }
}
