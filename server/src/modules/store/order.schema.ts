import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { ORDER_STATUS_VALUES } from '@dheergayush/contracts';
import type { OrderStatus } from '@dheergayush/contracts';

export type OrderDocument = HydratedDocument<Order>;

/**
 * A line on the order. **Immutable snapshot** (task 12).
 *
 * The name, the SKU, the unit price and the GST rate as they were when the customer
 * paid. A price change next month must not alter an old invoice, and neither must a
 * product being renamed or delisted — the invoice is a tax document and it has to keep
 * agreeing with the payment beside it.
 *
 * `productId` is kept alongside, but only as a pointer for restocking and reordering.
 * Nothing reads today's product to render an old order.
 */
@Schema({ _id: false })
export class OrderItem {
  @Prop({ type: Types.ObjectId, ref: 'Product', required: true })
  productId!: Types.ObjectId;

  @Prop({ type: String, required: true })
  name!: string;

  @Prop({ type: String, required: true })
  brand!: string;

  @Prop({ type: String, required: true })
  sku!: string;

  /** Paise, at purchase time. */
  @Prop({ type: Number, required: true })
  unitPrice!: number;

  @Prop({ type: Number, required: true })
  quantity!: number;

  @Prop({ type: Number, required: true })
  gstRate!: number;

  /** Needed on the invoice, and it can change in the catalogue. Snapshotted. */
  @Prop({ type: String, required: true })
  hsnCode!: string;
}

export const OrderItemSchema = SchemaFactory.createForClass(OrderItem);

/** Also an immutable snapshot: editing the address book must not rewrite an order. */
@Schema({ _id: false })
export class OrderAddress {
  @Prop({ type: String, required: true })
  name!: string;

  @Prop({ type: String, required: true })
  phone!: string;

  @Prop({ type: String, required: true })
  line1!: string;

  @Prop({ type: String, default: null })
  line2!: string | null;

  @Prop({ type: String, required: true })
  city!: string;

  @Prop({ type: String, required: true })
  state!: string;

  @Prop({ type: String, required: true })
  pincode!: string;
}

export const OrderAddressSchema = SchemaFactory.createForClass(OrderAddress);

/** Every figure in paise, integer. Computed once and frozen with the order. */
@Schema({ _id: false })
export class OrderAmounts {
  @Prop({ type: Number, required: true })
  subtotal!: number;

  @Prop({ type: Number, required: true })
  deliveryFee!: number;

  @Prop({ type: Number, required: true, default: 0 })
  discount!: number;

  @Prop({ type: Number, required: true })
  gstTotal!: number;

  @Prop({ type: Number, required: true })
  grandTotal!: number;
}

export const OrderAmountsSchema = SchemaFactory.createForClass(OrderAmounts);

@Schema({ _id: false })
export class OrderTimelineEntry {
  @Prop({ type: String, required: true, enum: ORDER_STATUS_VALUES })
  status!: OrderStatus;

  @Prop({ type: Date, required: true })
  at!: Date;

  @Prop({ type: String, default: null })
  note!: string | null;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  byUserId!: Types.ObjectId | null;
}

export const OrderTimelineEntrySchema = SchemaFactory.createForClass(OrderTimelineEntry);

@Schema({ _id: false })
export class OrderDelivery {
  @Prop({ type: String, default: null })
  partner!: string | null;

  @Prop({ type: String, default: null })
  awb!: string | null;

  @Prop({ type: String, default: null })
  trackingUrl!: string | null;

  @Prop({ type: Date, default: null })
  estimatedAt!: Date | null;

  @Prop({ type: Date, default: null })
  deliveredAt!: Date | null;
}

export const OrderDeliverySchema = SchemaFactory.createForClass(OrderDelivery);

/**
 * An order.
 *
 * The same shape of guarantee as a consultation, for the same reason: money has moved.
 * Status changes go through `OrderService.transition`, which asserts against the table
 * in `order.state-machine.ts` and refuses anything not on it. **Stock is decremented in
 * the same transaction as `pending_payment → confirmed`**, and only a verified webhook
 * can trigger that (rule 4).
 */
@Schema({ timestamps: true, collection: 'orders' })
export class Order {
  /**
   * Human-quotable, e.g. `DG-2026-000123`.
   *
   * Unique. What a customer reads out on the phone, so it is short, unambiguous, and
   * never the Mongo id — an ObjectId cannot be dictated over a bad line.
   */
  @Prop({ type: String, required: true, unique: true, index: true })
  orderNumber!: string;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  /** Set when the order came from a prescription (task 15). */
  @Prop({ type: Types.ObjectId, ref: 'Prescription', default: null, index: true })
  prescriptionId!: Types.ObjectId | null;

  @Prop({ type: [OrderItemSchema], required: true })
  items!: OrderItem[];

  @Prop({ type: OrderAddressSchema, required: true })
  address!: OrderAddress;

  @Prop({ type: OrderAmountsSchema, required: true })
  amounts!: OrderAmounts;

  @Prop({ type: Types.ObjectId, ref: 'Payment', default: null })
  paymentId!: Types.ObjectId | null;

  @Prop({
    type: String,
    required: true,
    enum: ORDER_STATUS_VALUES,
    default: 'pending_payment',
    index: true,
  })
  status!: OrderStatus;

  @Prop({ type: [OrderTimelineEntrySchema], default: [] })
  timeline!: OrderTimelineEntry[];

  @Prop({ type: OrderDeliverySchema, default: () => ({}) })
  delivery!: OrderDelivery;

  /** Object key for the GST invoice. Null until it renders. */
  @Prop({ type: String, default: null })
  invoiceObjectKey!: string | null;

  /**
   * True once the confirming transaction has taken the stock.
   *
   * The guard that makes restocking exactly-once: a cancellation returns units only if
   * this is set, and clears it in the same update. Without it, two cancellations — or a
   * cancel racing a return — would credit the same units twice, and the catalogue would
   * slowly invent inventory that does not exist.
   */
  @Prop({ type: Boolean, required: true, default: false })
  stockCommitted!: boolean;
}

export const OrderSchema = SchemaFactory.createForClass(Order);

/** The patient's order history, newest first. */
OrderSchema.index({ userId: 1, createdAt: -1 });

/** The admin queue in phase 10: what is waiting to be packed. */
OrderSchema.index({ status: 1, createdAt: 1 });
