import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type CartDocument = HydratedDocument<Cart>;

@Schema({ _id: false })
export class CartItem {
  @Prop({ type: Types.ObjectId, ref: 'Product', required: true })
  productId!: Types.ObjectId;

  @Prop({ type: Number, required: true, min: 1 })
  quantity!: number;

  @Prop({ type: Date, required: true, default: () => new Date() })
  addedAt!: Date;
}

export const CartItemSchema = SchemaFactory.createForClass(CartItem);

/**
 * The cart. **Server-side, and it stores no prices.**
 *
 * Two decisions, and both are the phase's whole point:
 *
 * 1. **Server-side**, so it survives the web→app switch. A patient who adds three
 *    things on a laptop and pays on their phone is the normal case here, not an edge
 *    one, and a `localStorage` cart loses them at exactly that moment.
 * 2. **`productId` and `quantity` only — never a price.** Prices are read live from
 *    `products` on every render, so a cart left open for a week cannot lock in last
 *    week's price. A stored price is a second copy of a fact that lives on the product
 *    (rule 1), and the copy is the one that goes stale.
 *
 * The order is where a price *does* get frozen, and that is correct: an order is a
 * record of what somebody actually paid. A cart is an intention.
 */
@Schema({ timestamps: true, collection: 'carts' })
export class Cart {
  /** One cart per person. Unique, so a race cannot create a second. */
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, unique: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: [CartItemSchema], default: [] })
  items!: CartItem[];

  /**
   * Set when a doctor pushes a prescription into the cart.
   *
   * It is what satisfies the prescription gate at checkout, and it is a reference
   * rather than a copy: whether the prescription is still current — not superseded —
   * is read from `prescriptions` at the moment of checkout, not remembered here.
   */
  @Prop({ type: Types.ObjectId, ref: 'Prescription', default: null })
  prescriptionId!: Types.ObjectId | null;
}

export const CartSchema = SchemaFactory.createForClass(Cart);
