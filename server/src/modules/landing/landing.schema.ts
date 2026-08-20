import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { LANDING_SECTION_KEY_VALUES } from '@dheergayush/contracts';
import type { LandingSectionKey } from '@dheergayush/contracts';

export type LandingBannerDocument = HydratedDocument<LandingBanner>;
export type LandingSectionDocument = HydratedDocument<LandingSection>;

/**
 * A promotional banner on the landing page.
 *
 * **Whether it is live is computed, never stored.** There is no `isLive` flag and no
 * sweeper to maintain one: liveness is `isActive && startsAt <= now && (endsAt is null
 * || endsAt >= now)`, evaluated in the query every time. A cached flag would be wrong
 * between sweeps, and for a sale banner "wrong for a few minutes" means showing an
 * offer that has expired — which is a promise to a customer.
 *
 * The same reasoning that keeps `followUpPlans` from being spent on a cached `status`.
 */
@Schema({ timestamps: true, collection: 'landingBanners' })
export class LandingBanner {
  @Prop({ type: String, required: true, trim: true })
  title!: string;

  @Prop({ type: String, default: null, trim: true })
  subtitle!: string | null;

  @Prop({ type: String, default: null })
  description!: string | null;

  /** Storage key or absolute URL. Resolved by `UploadsService.resolveUrl`. */
  @Prop({ type: String, default: null })
  imageObjectKey!: string | null;

  @Prop({ type: String, default: null })
  imageAlt!: string | null;

  @Prop({ type: String, default: null, trim: true })
  ctaLabel!: string | null;

  @Prop({ type: String, default: null, trim: true })
  ctaHref!: string | null;

  @Prop({ type: Date, required: true })
  startsAt!: Date;

  /** Null means "until switched off". A campaign with no end date is a real thing. */
  @Prop({ type: Date, default: null })
  endsAt!: Date | null;

  /**
   * The manual switch, separate from the schedule.
   *
   * An admin needs to be able to pull a banner *now* without editing its dates — a
   * campaign taken down mid-flight should not have its history rewritten to say it
   * ended earlier than it did.
   */
  @Prop({ type: Boolean, required: true, default: true })
  isActive!: boolean;

  /** Higher shows first. Ties fall back to newest. */
  @Prop({ type: Number, required: true, default: 0 })
  priority!: number;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  createdByUserId!: Types.ObjectId;
}

export const LandingBannerSchema = SchemaFactory.createForClass(LandingBanner);

/**
 * The public read's only query: active, started, not expired, by priority.
 *
 * This is the most-hit page on the site, so the index covers the whole predicate rather
 * than letting Mongo filter a collection scan.
 */
LandingBannerSchema.index(
  { isActive: 1, startsAt: 1, endsAt: 1, priority: -1 },
  { name: 'banner_live_window' },
);

/**
 * An admin override for one landing-page surface.
 *
 * **Every field is nullable and null means "use the built-in copy".** The page keeps
 * its `next-intl` messages as the default and this layer sits on top, so the CMS
 * changes what somebody wanted changed and leaves translation a translation job rather
 * than turning every string on the site into a database row that has to be re-entered
 * in each language.
 */
@Schema({ timestamps: true, collection: 'landingSections' })
export class LandingSection {
  @Prop({
    type: String,
    required: true,
    unique: true,
    enum: LANDING_SECTION_KEY_VALUES,
  })
  key!: LandingSectionKey;

  @Prop({ type: String, default: null })
  mediaObjectKey!: string | null;

  @Prop({ type: String, default: null })
  mediaAlt!: string | null;

  @Prop({ type: String, default: null })
  headline!: string | null;

  @Prop({ type: String, default: null })
  subheadline!: string | null;

  @Prop({ type: String, default: null })
  ctaLabel!: string | null;

  @Prop({ type: String, default: null })
  ctaHref!: string | null;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  updatedByUserId!: Types.ObjectId | null;
}

export const LandingSectionSchema = SchemaFactory.createForClass(LandingSection);
