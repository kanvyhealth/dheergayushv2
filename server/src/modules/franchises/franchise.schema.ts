import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { FRANCHISE_STATUS_VALUES } from '@dheergayush/contracts';
import type { FranchiseStatus } from '@dheergayush/contracts';

export type FranchiseDocument = HydratedDocument<Franchise>;

/**
 * A franchise, as an admin-managed directory record.
 *
 * The hierarchy is **State → District → Franchise**, and it is expressed as two indexed
 * strings rather than two collections. That is a deliberate limit on this phase: a
 * `states` collection and a `districts` collection would imply an authority this
 * platform does not have — nobody here maintains the canonical list of Indian
 * districts — and would turn "add a franchise in a new district" into a two-step
 * administrative task for no benefit.
 *
 * **Franchises own nothing yet.** No doctors, no revenue, no orders, no logins, no
 * permissions. There is deliberately no `franchiseId` on `doctorProfiles`: a field that
 * nothing writes is how `verification.documents` sat dead for eight phases and then
 * surprised somebody. Associating practitioners is a one-line schema change in the
 * phase that actually uses it.
 */
@Schema({ timestamps: true, collection: 'franchises' })
export class Franchise {
  @Prop({ type: String, required: true, trim: true })
  name!: string;

  /** An internal reference, if the business uses one. Unique where present. */
  @Prop({ type: String, default: null, trim: true })
  code!: string | null;

  @Prop({ type: String, required: true, trim: true })
  state!: string;

  @Prop({ type: String, required: true, trim: true })
  district!: string;

  @Prop({ type: String, default: null, trim: true })
  addressLine1!: string | null;

  @Prop({ type: String, default: null, trim: true })
  addressLine2!: string | null;

  @Prop({ type: String, default: null, trim: true })
  city!: string | null;

  @Prop({ type: String, default: null, trim: true })
  pincode!: string | null;

  @Prop({ type: String, default: null, trim: true })
  contactPerson!: string | null;

  @Prop({ type: String, default: null, trim: true })
  contactPhone!: string | null;

  @Prop({ type: String, default: null, trim: true })
  contactEmail!: string | null;

  @Prop({ type: String, default: null, trim: true })
  registrationNumber!: string | null;

  @Prop({ type: String, default: null })
  notes!: string | null;

  /**
   * Deactivated rather than deleted.
   *
   * A franchise that closed is part of the record — it had a contact, an address and a
   * period of operation — and removing the row would make any future association
   * (orders, practitioners) point at nothing. The same reasoning as delisting a product
   * instead of deleting it.
   */
  @Prop({
    type: String,
    required: true,
    enum: FRANCHISE_STATUS_VALUES,
    default: 'active',
    index: true,
  })
  status!: FranchiseStatus;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  createdByUserId!: Types.ObjectId;
}

export const FranchiseSchema = SchemaFactory.createForClass(Franchise);

/** The filter the admin screen actually uses: state, then district. */
FranchiseSchema.index({ state: 1, district: 1 }, { name: 'franchise_by_region' });

/**
 * Unique where a code was given.
 *
 * **Partial on `$type: 'string'`, not sparse.** `code` defaults to `null`, and a sparse
 * index skips *missing* fields rather than null ones — so every franchise without a
 * code would carry an explicit null and the second one created would collide. Three
 * indexes in this codebase have had exactly that bug.
 */
FranchiseSchema.index(
  { code: 1 },
  {
    unique: true,
    name: 'franchise_code_unique',
    partialFilterExpression: { code: { $type: 'string' } },
  },
);
