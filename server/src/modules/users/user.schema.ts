import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

import { DEFAULT_TIMEZONE } from '../doctors/availability';

/**
 * An entry in a user's address book (docs/data-model.md, `users.addresses`).
 *
 * Subdocuments rather than a separate collection: an address has no life of its own,
 * is always read with its user, and is snapshotted onto an order at checkout anyway.
 *
 * **Every `@Prop` in this codebase declares its `type` explicitly.** `@nestjs/mongoose`
 * would otherwise read it from `design:type` decorator metadata, which has two
 * problems: a union like `string | null` erases to `Object` and crashes the API at
 * boot, and Vitest's esbuild transform does not emit the metadata at all — so a schema
 * module cannot be imported by a unit test. Declaring the type is one word and removes
 * both.
 */
@Schema({ _id: true })
export class Address {
  @Prop({ type: String, required: true, trim: true })
  label!: string;

  @Prop({ type: String, required: true, trim: true })
  line1!: string;

  @Prop({ type: String, trim: true, default: null })
  line2!: string | null;

  @Prop({ type: String, required: true, trim: true })
  city!: string;

  @Prop({ type: String, required: true, trim: true })
  state!: string;

  @Prop({ type: String, required: true, trim: true })
  pincode!: string;

  @Prop({ type: Boolean, required: true, default: false })
  isDefault!: boolean;
}

export const AddressSchema = SchemaFactory.createForClass(Address);

export type UserDocument = HydratedDocument<User>;

@Schema({ timestamps: true, collection: 'users' })
export class User {
  /**
   * The Firebase account this user signs in with. Unique: two users sharing a
   * firebaseUid would mean one phone owning two identities.
   */
  @Prop({ type: String, required: true, unique: true, index: true })
  firebaseUid!: string;

  @Prop({
    type: String,
    required: true,
    enum: ['patient', 'doctor', 'admin'],
    default: 'patient',
    index: true,
  })
  role!: 'patient' | 'doctor' | 'admin';

  /** E.164. Never logged (CLAUDE.md rule 8) — `logging/redact.ts` strips it. */
  @Prop({ type: String, required: true, unique: true, index: true })
  phone!: string;

  @Prop({ type: String, required: true, trim: true })
  name!: string;

  // Uniqueness is a partial index declared below, not `sparse` — see the note there.
  @Prop({ type: String, default: null })
  email!: string | null;

  @Prop({ type: String, enum: ['male', 'female', 'other', null], default: null })
  gender!: 'male' | 'female' | 'other' | null;

  @Prop({ type: Date, default: null })
  dateOfBirth!: Date | null;

  /**
   * What this person does, and what they react to.
   *
   * Patient-authored and clinically relevant — in Ayurveda a weaver's shoulder and a
   * driver's back are different conversations, and an allergy is the fact a prescriber
   * most needs before writing anything.
   *
   * On `users` rather than in a clinical collection because they are the patient's
   * account of *themselves*, not a practitioner's record *about* them. That is the same
   * line `medication/` and `clinical/` are split along, and it decides the
   * authorisation: a treating doctor reads these and can never write them.
   */
  @Prop({ type: String, default: null })
  occupation!: string | null;

  @Prop({ type: [String], default: [] })
  allergies!: string[];

  /**
   * The terms of engagement, recorded separately from the privacy consent above.
   *
   * Two agreements, two records. DPDP requires consent to be demonstrable, and a single
   * timestamp cannot say which of two documents somebody accepted — nor can it show
   * that a practitioner who joined last year agreed to terms that have since changed.
   */
  @Prop({ type: Date, default: null })
  termsAcceptedAt!: Date | null;

  @Prop({ type: String, default: null })
  termsVersion!: string | null;

  /**
   * Notification type → the channels it may use.
   *
   * A free-form map, keyed by the same open `type` string the notifications carry, so
   * a v2 message type needs no migration here either. An absent key means "defaults",
   * which is why this is not seeded with every type at signup — a stored copy of the
   * defaults would go stale the moment a default changed.
   *
   * Transactional types are refused at the service, not filtered here: the preference
   * a patient cannot set should produce an error, not vanish.
   */
  @Prop({ type: Object, default: {} })
  notificationPreferences!: Record<string, string[]>;

  @Prop({ type: String, required: true, default: 'en' })
  preferredLanguage!: string;

  /**
   * Where this person is, as an IANA zone.
   *
   * Distinct from the timezone on a medicine reminder, which answers a different
   * question — "which clock is this course anchored to". Changing this does not
   * reschedule a course already under way; see `medicine-reminder.schema.ts`.
   */
  @Prop({ type: String, required: true, default: DEFAULT_TIMEZONE })
  timezone!: string;

  @Prop({ type: [AddressSchema], default: [] })
  addresses!: Types.DocumentArray<Address>;

  /**
   * DPDP Act 2023 consent, captured at signup. Nullable because it records *when*
   * consent was given, and "not yet" is a real state — a user who has not consented
   * has not completed signup.
   */
  @Prop({ type: Date, default: null })
  consentedAt!: Date | null;

  /**
   * Which privacy notice they consented to.
   *
   * DPDP requires consent to be *demonstrable*, and "they consented" is not
   * demonstrable without knowing to what. Null on accounts created before this was
   * recorded — an honest gap is better than back-filling a version we cannot prove.
   */
  @Prop({ type: String, default: null })
  consentPolicyVersion!: string | null;

  @Prop({ type: String, required: true, enum: ['active', 'suspended'], default: 'active' })
  status!: 'active' | 'suspended';

  /**
   * bcrypt hash. Set at registration; absent on accounts that have never chosen a
   * password (e.g. legacy Firebase-only sign-ins). Never exposed on the wire.
   */
  @Prop({ type: String, default: null, select: false })
  passwordHash!: string | null;

  @Prop({ type: Date, default: null })
  profileCompletedAt!: Date | null;

  @Prop({ type: Boolean, default: false })
  _deleted!: boolean;
}

export const UserSchema = SchemaFactory.createForClass(User);

/**
 * Email uniqueness. **Partial, not sparse** — and this one was silently broken.
 *
 * A sparse index skips documents where the field is *missing*, not documents where it is
 * present and `null`. `email` defaults to `null`, so every user without one carried an
 * explicit null and they all collided. The index therefore **failed to build**, and
 * Mongoose reports that on an `index` event nobody was listening to: the API booted
 * fine, `pnpm seed` succeeded, and there was simply no uniqueness constraint on email
 * at all. `UsersService.updateProfile` has duplicate-key handling that could never fire.
 *
 * Found in phase 5 while fixing the same mistake on `refunds` and `payments`, where it
 * would have cost real money. `$type: 'string'` indexes only the users that actually
 * have an address.
 */
UserSchema.index(
  { email: 1 },
  { unique: true, partialFilterExpression: { email: { $type: 'string' } } },
);

/**
 * A user has exactly one default address whenever they have any at all.
 *
 * The rule: if exactly one is flagged, keep it; if several are, the last one wins;
 * if none is and there are addresses, the first becomes default.
 *
 * A standalone function so it can be unit-tested without a database — "zero or two
 * defaults" is the bug this area is most likely to produce, and a rule that is only
 * exercised through a live Mongo connection is a rule nobody tests.
 */
export function normaliseDefaultAddress(addresses: readonly { isDefault: boolean }[]): void {
  if (addresses.length === 0) return;

  const flagged = addresses.filter((address) => address.isDefault);

  if (flagged.length === 0) {
    addresses[0]!.isDefault = true;
  } else if (flagged.length > 1) {
    const winner = flagged[flagged.length - 1];
    for (const address of addresses) address.isDefault = address === winner;
  }
}

/**
 * Applied on every save rather than only in the service, so that any future write
 * path — a migration, an admin tool, the seed script — cannot leave the invariant
 * broken.
 */
UserSchema.pre('save', function applyDefaultAddressInvariant(next) {
  if (this.addresses) normaliseDefaultAddress(this.addresses);
  next();
});
