import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { PAYOUT_DETAILS_METHOD_VALUES } from '@dheergayush/contracts';
import type { PayoutDetailsMethod } from '@dheergayush/contracts';

export type DoctorPayoutDetailsDocument = HydratedDocument<DoctorPayoutDetails>;

/**
 * Where a practitioner's consultation fees are sent.
 *
 * **A collection of its own, not fields on `doctorProfiles`** — and that is the first
 * security decision here rather than a filing preference. The doctor profile DTO is
 * returned by the *public* doctor search; anything living on that document is one
 * careless spread away from publication, which is exactly the risk
 * `DoctorsService.decorate()` already warns about for verification documents.
 *
 * Every sensitive field is stored **sealed** — AES-256-GCM, bound by AAD to
 * `doctorPayoutDetails:{doctorId}:{field}` so a ciphertext cannot be moved between
 * practitioners or between fields. See `common/field-crypto.ts`. The plaintext is
 * reachable through exactly one endpoint, which writes an audit row before it answers.
 *
 * `last4` is the deliberate exception: plaintext, four characters, so a screen can show
 * "•••• 4471" without decrypting anything. That keeps the audited reveal a decision
 * somebody makes rather than something every listing does by accident.
 */
@Schema({ timestamps: true, collection: 'doctorPayoutDetails' })
export class DoctorPayoutDetails {
  @Prop({ type: Types.ObjectId, ref: 'DoctorProfile', required: true, unique: true, index: true })
  doctorId!: Types.ObjectId;

  @Prop({ type: String, required: true, enum: PAYOUT_DETAILS_METHOD_VALUES })
  method!: PayoutDetailsMethod;

  // ── sealed ──────────────────────────────────────────────────────────────
  // `v1.<iv>.<tag>.<ciphertext>`, base64url. Null when not applicable to the method.

  @Prop({ type: String, default: null })
  upiIdEnc!: string | null;

  @Prop({ type: String, default: null })
  accountHolderNameEnc!: string | null;

  @Prop({ type: String, default: null })
  accountNumberEnc!: string | null;

  @Prop({ type: String, default: null })
  ifscEnc!: string | null;

  // ── plaintext, for display only ─────────────────────────────────────────

  /**
   * The bank, in plaintext, and deliberately so.
   *
   * "HDFC Bank" identifies an institution, not an account — it is on the front of a
   * building. Sealing it would buy nothing and would force the masked view to decrypt
   * in order to render "HDFC •••• 4471", which is precisely the habit that turns an
   * audited reveal into something every page does.
   */
  @Prop({ type: String, default: null })
  bankName!: string | null;

  /** Last four of the account number, or of the UPI id. Never enough to pay into. */
  @Prop({ type: String, default: null })
  last4!: string | null;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  updatedByUserId!: Types.ObjectId;
}

export const DoctorPayoutDetailsSchema =
  SchemaFactory.createForClass(DoctorPayoutDetails);
