import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type SettingsDocument = HydratedDocument<Settings>;

/**
 * The single settings document (docs/data-model.md, `settings`).
 *
 * **One row, keyed on a constant.** These values are the ones v1 hardcoded across
 * pages — a support number in a footer, a delivery threshold in a checkout component,
 * another one in an email template — and they drifted, so a customer read one figure
 * on the basket page and was charged against another.
 *
 * A settings *collection* rather than environment variables because these are business
 * decisions, not deployment configuration: somebody who is not deploying anything needs
 * to change the free-delivery threshold, and a redeploy to do it is a threshold that
 * never changes.
 */
@Schema({ timestamps: true, collection: 'settings' })
export class Settings {
  /**
   * Always `global`. A unique index on a constant is how a "single document" is
   * enforced in MongoDB — without it, two writers create two rows and the platform
   * starts answering different questions depending on which one it reads.
   */
  @Prop({ type: String, required: true, unique: true, default: 'global' })
  key!: string;

  /** Paise. Charged when the basket is below the threshold. */
  @Prop({ type: Number, required: true, default: 5_000 })
  deliveryFee!: number;

  /** Paise. ₹1,000 today (spec 8.8) — data, so it can move without a deploy. */
  @Prop({ type: Number, required: true, default: 100_000 })
  freeDeliveryThreshold!: number;

  @Prop({ type: String, required: true, default: 'support@dheergayush.net' })
  supportEmail!: string;

  @Prop({ type: String, required: true, default: '+91 7842736777' })
  supportPhone!: string;

  /**
   * The follow-up plan window and its free calls.
   *
   * Defaults match `SHARED_CONSTANTS.FOLLOW_UP_PLAN_DAYS` and `FOLLOW_UP_FREE_CALLS`,
   * which remain the values the **clients** display. A plan already issued carries its
   * own copy — see `followUpPlans` — so changing these does not retroactively lengthen
   * or shorten a plan somebody is already using. That is deliberate: a patient told
   * they had three calls keeps three.
   */
  @Prop({ type: Number, required: true, default: 15 })
  followUpPlanDays!: number;

  @Prop({ type: Number, required: true, default: 3 })
  followUpFreeCalls!: number;

  /**
   * How long a doctor has to answer before the consultation times out and refunds.
   *
   * Seconds here, milliseconds in `SHARED_CONSTANTS.CONSULTATION_TIMEOUT_MS`. Seconds
   * because the person editing this is choosing "forty-five seconds", and a field
   * showing 45000 invites somebody to type 45.
   */
  @Prop({ type: Number, required: true, default: 45 })
  consultationTimeoutSeconds!: number;

  /**
   * The platform's cut of a consultation fee, in basis points. 1500 = 15%.
   *
   * Data rather than a constant because it is a commercial term, not a deployment
   * detail — the same reasoning as the delivery threshold above. Changing it must not
   * need a redeploy, and it must not rewrite history either: a consultation stamps the
   * rate in force at the moment it completed onto `consultations.settlement`, so a rate
   * change next month cannot restate what a doctor earned last month.
   *
   * Basis points, integer, for the reason `Bps` gives in the contract: a rate is
   * money-adjacent and obeys rule 5. It also makes 12.5% expressible.
   */
  @Prop({ type: Number, required: true, default: 1_500, min: 0, max: 10_000 })
  platformCommissionBps!: number;

  /**
   * The seller's own GST registration, printed on every invoice.
   *
   * Null until somebody supplies it. An invoice renders without it rather than with a
   * placeholder — a made-up GSTIN on a tax document is worse than a missing one, and
   * the missing one is visible.
   */
  @Prop({ type: String, default: null })
  companyGstin!: string | null;

  @Prop({ type: String, required: true, default: 'DHEERGAYUSH INDIA PRIVATE LIMITED' })
  companyName!: string;

  @Prop({
    type: String,
    default:
      '21-8-89, Revenue Ward 46, Satyanarayanapuram, Vijayawada Urban, Krishna District – 520011, Andhra Pradesh, India.',
  })
  companyAddress!: string | null;
}

export const SettingsSchema = SchemaFactory.createForClass(Settings);
