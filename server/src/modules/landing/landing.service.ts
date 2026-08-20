import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { LANDING_SECTION_KEY_VALUES } from '@dheergayush/contracts';
import type {
  LandingBanner as LandingBannerDto,
  LandingBannerInput,
  LandingBannerList,
  LandingContent,
  LandingSection as LandingSectionDto,
  LandingSectionInput,
  LandingSectionKey,
  LandingSectionList,
} from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { AuditService } from '../audit/audit.module';
import { UploadsService } from '../uploads/uploads.service';
import {
  LandingBanner,
  LandingSection,
  type LandingBannerDocument,
  type LandingSectionDocument,
} from './landing.schema';

const MAX_PAGE_SIZE = 100;

/**
 * The landing page's configurable content.
 *
 * Two things live here and they answer different questions. **Banners** are campaigns:
 * scheduled, prioritised, and gone when they expire. **Sections** are the page's own
 * surfaces — the hero, the three cards, the closing panel — which always exist and
 * which an admin may override.
 *
 * Neither replaces the message files. `next-intl` still holds every default string, so
 * a section with no override renders exactly as it did before this module existed, and
 * a future translation is a translation rather than a data migration.
 */
@Injectable()
export class LandingService {
  constructor(
    @InjectModel(LandingBanner.name) private readonly banners: Model<LandingBanner>,
    @InjectModel(LandingSection.name) private readonly sections: Model<LandingSection>,
    private readonly uploads: UploadsService,
    private readonly audit: AuditService,
  ) {}

  // ------------------------------------------------------------------ public --

  /**
   * What the landing page renders.
   *
   * One call for both halves — this is the most-requested page on the site and two
   * round trips for content that changes twice a month would be waste.
   */
  /**
   * The landing page's content, for anybody at all.
   *
   * **Object keys are stripped.** `mediaObjectKey` is the path inside the bucket, and
   * this endpoint is unauthenticated — publishing it tells every visitor how storage is
   * laid out and what a neighbouring key would look like, for no benefit: the page
   * renders from `mediaUrl`, which is signed and expires. The admin endpoints still
   * return the key, because the admin form needs to show what is set.
   */
  async content(now = new Date()): Promise<LandingContent> {
    const [banners, sections] = await Promise.all([
      this.liveBanners(now),
      this.allSections(),
    ]);

    return {
      banners: banners.map((banner) => ({ ...banner, imageObjectKey: null })),
      sections: sections.map((section) => ({ ...section, mediaObjectKey: null })),
    };
  }

  /**
   * Banners that are live **right now**.
   *
   * The window is evaluated in the query rather than against a stored flag, so an
   * expired campaign cannot linger. `endsAt: null` means "until switched off", which is
   * why the `$or` is needed — `{ $gte: now }` alone would exclude every open-ended
   * banner, and they are the common case.
   */
  private async liveBanners(now: Date): Promise<LandingBannerDto[]> {
    const rows = await this.banners
      .find({
        isActive: true,
        startsAt: { $lte: now },
        $or: [{ endsAt: null }, { endsAt: { $gte: now } }],
      })
      .sort({ priority: -1, createdAt: -1 });

    return this.decorateBanners(rows, now);
  }

  // ------------------------------------------------------------------- admin --

  async adminListBanners(query: {
    page?: number;
    limit?: number;
  }): Promise<LandingBannerList> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, query.limit ?? 20));

    const [total, rows] = await Promise.all([
      this.banners.countDocuments({}),
      this.banners
        .find({})
        .sort({ priority: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    // Everything, including expired and inactive — an admin needs to see what *was*
    // scheduled, not only what is showing. `live` on each row says which is which.
    return {
      data: await this.decorateBanners(rows, new Date()),
      meta: { page, limit, total },
    };
  }

  async createBanner(
    input: LandingBannerInput,
    adminId: Types.ObjectId,
  ): Promise<LandingBannerDto> {
    const created = await this.banners.create({
      ...normaliseBanner(input),
      createdByUserId: adminId,
    });

    await this.audit.record({
      actorId: adminId,
      actorRole: 'admin',
      action: 'banner.created',
      entityType: 'banner',
      entityId: created._id,
      after: { title: created.title, startsAt: created.startsAt, isActive: created.isActive },
    });

    return (await this.decorateBanners([created], new Date()))[0] as LandingBannerDto;
  }

  async updateBanner(
    bannerId: string,
    input: LandingBannerInput,
    adminId: Types.ObjectId,
  ): Promise<LandingBannerDto> {
    const banner = await this.requireBanner(bannerId);
    const before = { title: banner.title, isActive: banner.isActive, priority: banner.priority };

    Object.assign(banner, normaliseBanner(input));
    await banner.save();

    await this.audit.record({
      actorId: adminId,
      actorRole: 'admin',
      action: 'banner.updated',
      entityType: 'banner',
      entityId: banner._id,
      before,
      after: { title: banner.title, isActive: banner.isActive, priority: banner.priority },
    });

    return (await this.decorateBanners([banner], new Date()))[0] as LandingBannerDto;
  }

  /**
   * Deleting a banner really deletes it.
   *
   * Unlike a product or a franchise, a banner references nothing and nothing references
   * it — there is no order pointing at last Diwali's artwork. Keeping expired campaigns
   * around as tombstones would only make the admin list harder to read, and an admin
   * who wants to keep one can deactivate it instead.
   */
  async deleteBanner(bannerId: string, adminId: Types.ObjectId): Promise<void> {
    const banner = await this.requireBanner(bannerId);

    await this.banners.deleteOne({ _id: banner._id });

    await this.audit.record({
      actorId: adminId,
      actorRole: 'admin',
      action: 'banner.deleted',
      entityType: 'banner',
      entityId: banner._id,
      before: { title: banner.title },
    });
  }

  /** Every key, configured or not — an admin needs to see what *can* be overridden. */
  async adminListSections(): Promise<LandingSectionList> {
    return { data: await this.allSections() };
  }

  async updateSection(
    key: LandingSectionKey,
    input: LandingSectionInput,
    adminId: Types.ObjectId,
  ): Promise<LandingSectionDto> {
    if (!(LANDING_SECTION_KEY_VALUES as readonly string[]).includes(key)) {
      throw new AppException(ErrorCode.NOT_FOUND, 'No such landing section.', 404);
    }

    /*
      `null` clears an override; an absent key leaves it alone.

      The distinction matters: an admin editing only the headline must not blank the
      image they set last month, and an admin who explicitly clears the headline must
      get the built-in copy back rather than an empty heading.
    */
    const patch: Record<string, unknown> = {};
    for (const field of [
      'mediaObjectKey',
      'mediaAlt',
      'headline',
      'subheadline',
      'ctaLabel',
      'ctaHref',
    ] as const) {
      if (input[field] !== undefined) {
        const value = input[field];
        patch[field] = typeof value === 'string' ? value.trim() || null : null;
      }
    }

    patch['updatedByUserId'] = adminId;

    const saved = await this.sections.findOneAndUpdate(
      { key },
      { $set: patch, $setOnInsert: { key } },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    );

    await this.audit.record({
      actorId: adminId,
      actorRole: 'admin',
      action: 'landing_section.updated',
      entityType: 'landing_section',
      entityId: saved._id,
      after: { key, fields: Object.keys(patch).filter((field) => field !== 'updatedByUserId') },
    });

    return (await this.decorateSections([saved]))[0] as LandingSectionDto;
  }

  // ---------------------------------------------------------------- internal --

  /**
   * Every declared key, with its override if one exists.
   *
   * Built from the enum rather than from what happens to be in the database, so a
   * section nobody has configured still appears — as an empty override, which is what
   * the page and the admin screen both need to see.
   */
  private async allSections(): Promise<LandingSectionDto[]> {
    const configured = await this.sections.find({});
    const byKey = new Map(configured.map((row) => [row.key, row]));

    return Promise.all(
      LANDING_SECTION_KEY_VALUES.map(async (key) => {
        const row = byKey.get(key);
        if (!row) {
          return {
            key,
            mediaUrl: null,
            mediaObjectKey: null,
            mediaAlt: null,
            headline: null,
            subheadline: null,
            ctaLabel: null,
            ctaHref: null,
            updatedAt: null,
          } satisfies LandingSectionDto;
        }

        return (await this.decorateSections([row]))[0] as LandingSectionDto;
      }),
    );
  }

  private async decorateSections(
    rows: readonly LandingSectionDocument[],
  ): Promise<LandingSectionDto[]> {
    return Promise.all(
      rows.map(async (row) => ({
        key: row.key,
        mediaUrl: await this.uploads.resolveUrl(row.mediaObjectKey, 3_600),
        mediaObjectKey: row.mediaObjectKey,
        mediaAlt: row.mediaAlt,
        headline: row.headline,
        subheadline: row.subheadline,
        ctaLabel: row.ctaLabel,
        ctaHref: row.ctaHref,
        updatedAt: (row.get('updatedAt') as Date | undefined)?.toISOString() ?? null,
      })),
    );
  }

  private async decorateBanners(
    rows: readonly LandingBannerDocument[],
    now: Date,
  ): Promise<LandingBannerDto[]> {
    return Promise.all(
      rows.map(async (row) => ({
        id: row._id.toString(),
        title: row.title,
        subtitle: row.subtitle,
        description: row.description,
        imageUrl: await this.uploads.resolveUrl(row.imageObjectKey, 3_600),
        imageObjectKey: row.imageObjectKey,
        imageAlt: row.imageAlt,
        ctaLabel: row.ctaLabel,
        ctaHref: row.ctaHref,
        startsAt: row.startsAt.toISOString(),
        endsAt: row.endsAt?.toISOString() ?? null,
        isActive: row.isActive,
        priority: row.priority,
        // Computed here from the same predicate the public query uses, so the admin
        // list and the live page can never disagree about what is showing.
        live: isLive(row, now),
        createdAt: (row.get('createdAt') as Date).toISOString(),
      })),
    );
  }

  private async requireBanner(bannerId: string): Promise<LandingBannerDocument> {
    if (!Types.ObjectId.isValid(bannerId)) {
      throw new AppException(ErrorCode.NOT_FOUND, 'No such banner.', 404);
    }

    const banner = await this.banners.findById(bannerId);
    if (!banner) throw new AppException(ErrorCode.NOT_FOUND, 'No such banner.', 404);

    return banner;
  }
}

// ------------------------------------------------------------------ helpers --

/**
 * The liveness rule, in one function.
 *
 * Shared between the admin list's `live` flag and — in spirit — the public query's
 * filter. Restating it in two places is how a screen starts disagreeing with the site.
 */
export function isLive(
  banner: Pick<LandingBanner, 'isActive' | 'startsAt' | 'endsAt'>,
  now: Date,
): boolean {
  if (!banner.isActive) return false;
  if (banner.startsAt > now) return false;
  if (banner.endsAt && banner.endsAt < now) return false;
  return true;
}

function normaliseBanner(input: LandingBannerInput): Record<string, unknown> {
  const text = (value: string | undefined): string | null => value?.trim() || null;

  return {
    title: input.title.trim(),
    subtitle: text(input.subtitle),
    description: text(input.description),
    imageObjectKey: text(input.imageObjectKey),
    imageAlt: text(input.imageAlt),
    ctaLabel: text(input.ctaLabel),
    ctaHref: text(input.ctaHref),
    startsAt: new Date(input.startsAt),
    endsAt: input.endsAt ? new Date(input.endsAt) : null,
    isActive: input.isActive ?? true,
    priority: input.priority ?? 0,
  };
}
