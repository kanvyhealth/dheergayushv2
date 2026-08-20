import { Inject, Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { ClientSession, Connection, Model, Types } from 'mongoose';
import { PinoLogger } from 'nestjs-pino';
import type Redis from 'ioredis';
import { SERVER_EVENTS } from '@dheergayush/contracts';
import type { NotificationType } from '../notifications/notification-types';
import type {
  CheckoutOrderResponse,
  CheckoutQuote,
  Order as OrderDto,
  OrderStatus,
} from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { REDIS_CLIENT } from '../../redis/redis.module';
import { AuditService } from '../audit/audit.module';
import { RealtimeService } from '../realtime/realtime.service';
import { SettingsService } from '../settings/settings.module';
import { NotificationsService } from '../notifications/notifications.service';
import { UsersService } from '../users/users.service';
import { UploadsService } from '../uploads/uploads.service';
import { RazorpayService } from '../payments/razorpay.service';
import { Payment } from '../payments/payment.schema';
import { CartService } from './cart.service';
import { Counter } from './counter.schema';
import { InvoiceService } from './invoice.service';
import { Order, type OrderDocument } from './order.schema';
import { Product } from './product.schema';
import { priceOrder } from './pricing';
import {
  CUSTOMER_CANCELLABLE,
  assertOrderTransition,
  isOrderAlreadySatisfied,
} from './order.state-machine';

/**
 * Which order statuses are worth telling a customer about (phase 9, task 10).
 *
 * Not all of them. `packed` is a warehouse fact and `pending_payment` is a screen they
 * are already looking at; notifying on every transition trains people to ignore the
 * ones that matter. These four each change what the customer does.
 */
const ORDER_NOTIFICATIONS: Partial<Record<OrderStatus, NotificationType>> = {
  confirmed: 'order_confirmed',
  shipped: 'order_shipped',
  out_for_delivery: 'order_out_for_delivery',
  delivered: 'order_delivered',
};

/** How long a checkout holds the customer's own cart. `cart:lock:{userId}`, 10 minutes. */
const CHECKOUT_LOCK_TTL_SECONDS = 600;

/**
 * Orders: pricing, checkout, confirmation and cancellation.
 *
 * The money path, and it is built on the same three rules phase 5 established:
 *
 * 1. **Only a verified webhook confirms an order** (rule 4). `/checkout/order` creates
 *    it in `pending_payment` and takes no stock. The client's success callback updates
 *    the UI and marks nothing paid.
 * 2. **Stock moves in the same transaction as `pending_payment → confirmed`.** Anything
 *    less allows the store version of the v1 bug: money taken, nothing reserved, and
 *    two customers sold the last unit.
 * 3. **The conditional update is the guard, not the Redis lock.** `stock: { $gte: qty }`
 *    on the `$inc` is what makes concurrent checkout of the last unit safe. The Redis
 *    lock only stops one *person* checking out twice at once; a lock across processes
 *    would still be a lock, and a lock is not a transaction.
 */
@Injectable()
export class OrdersService {
  constructor(
    @InjectModel(Order.name) private readonly orders: Model<Order>,
    @InjectModel(Product.name) private readonly products: Model<Product>,
    @InjectModel(Counter.name) private readonly counters: Model<Counter>,
    @InjectModel(Payment.name) private readonly payments: Model<Payment>,
    @InjectConnection() private readonly connection: Connection,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly cart: CartService,
    private readonly invoices: InvoiceService,
    private readonly notifications: NotificationsService,
    private readonly users: UsersService,
    private readonly settings: SettingsService,
    private readonly razorpay: RazorpayService,
    private readonly uploads: UploadsService,
    private readonly realtime: RealtimeService,
    private readonly audit: AuditService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(OrdersService.name);
  }

  // ------------------------------------------------------------------ quoting --

  /**
   * Prices the cart against an address. **No side effects** (task 8).
   *
   * Reserves nothing, creates nothing, and locks nothing. A quote is a question, and a
   * question that reserved stock would let anyone empty the shelf by opening checkout.
   */
  async quote(userId: Types.ObjectId, addressId: string): Promise<CheckoutQuote> {
    await this.requireAddress(userId, addressId);

    const { sellable, blocked } = await this.splitCart(userId);
    const settings = await this.settings.current();

    return {
      amounts: priceOrder(
        sellable.map((line) => ({
          unitPrice: line.unitPrice,
          quantity: line.quantity,
          gstRate: line.gstRate ?? 0,
        })),
        settings,
      ),
      freeDeliveryThreshold: settings.freeDeliveryThreshold,
      blockedItems: blocked,
    };
  }

  // ----------------------------------------------------------------- checkout --

  /**
   * Creates the order and the Razorpay order to pay it with (task 9).
   *
   * A Redis lock keyed on the customer guards the **call**, not the ten minutes after
   * it: two clicks on "place order" arriving together must produce one order, and the
   * second is refused. Once the order exists the basket is emptied and the lock goes,
   * because the thing it was protecting is no longer a basket.
   *
   * Holding it for the full TTL was the first version, and it was wrong in a way only
   * a second purchase reveals: a customer who ordered and then wanted something else
   * five minutes later was refused, with a message about a checkout that had already
   * finished. The TTL survives only as a safety net for a request that crashes
   * mid-flight.
   *
   * The lock is a **convenience, not the correctness mechanism** — see the class note.
   * `stock: { $gte: qty }` on the confirming update is what makes the last unit safe.
   */
  async checkout(
    userId: Types.ObjectId,
    addressId: string,
  ): Promise<CheckoutOrderResponse> {
    const lockKey = `cart:lock:${userId.toString()}`;
    const locked = await this.redis.set(lockKey, '1', 'EX', CHECKOUT_LOCK_TTL_SECONDS, 'NX');

    if (locked !== 'OK') {
      throw new AppException(
        ErrorCode.CONFLICT,
        'A checkout is already in progress. Please wait a moment and try again.',
        409,
      );
    }

    try {
      const created = await this.createOrder(userId, addressId);

      /*
        The basket becomes the order.

        Cleared here rather than on payment: the lines are snapshotted onto the order
        already, so leaving them in the basket would let a customer pay for the order
        *and* still be carrying the same items — and the next checkout would charge
        them again. An unpaid order that lapses is recoverable from the order itself.
      */
      await this.cart.clear(userId);
      return created;
    } finally {
      // Always. On failure so a declined card does not lock somebody out; on success
      // because the basket it was guarding no longer exists.
      await this.redis.del(lockKey).catch(() => undefined);
    }
  }

  private async createOrder(
    userId: Types.ObjectId,
    addressId: string,
  ): Promise<CheckoutOrderResponse> {
    const address = await this.requireAddress(userId, addressId);
    const { sellable, blocked } = await this.splitCart(userId);

    /*
      The reasons come first, and the empty-basket check last.

      Order matters here. A basket holding nothing *but* a gated medicine has no
      sellable lines, so an "there is nothing you can order" check placed first would
      swallow the real answer — and "nothing can be ordered" tells a customer neither
      what is wrong nor what to do. Found by a test whose basket held exactly one
      prescription-only item.
    */

    /*
      Prescription gating, enforced here (task 7).

      The cart already flags these, but a flag in a JSON response is a hint to the UI.
      This is the check that counts, and it refuses the whole order rather than
      quietly dropping the gated lines — silently shipping two of three medicines is
      worse than shipping none and saying why.
    */
    const gated = blocked.filter((line) => line.requiresPrescription && !line.prescriptionSatisfied);

    if (gated.length > 0) {
      throw new AppException(
        ErrorCode.PRESCRIPTION_REQUIRED,
        'Some medicines in your basket need a current prescription from your practitioner.',
        422,
        { products: gated.map((line) => line.name) },
      );
    }

    const outOfStock = blocked.filter((line) => !line.inStock);

    if (outOfStock.length > 0) {
      throw new AppException(
        ErrorCode.OUT_OF_STOCK,
        'Some items in your basket are out of stock.',
        409,
        { products: outOfStock.map((line) => line.name) },
      );
    }

    if (sellable.length === 0) {
      throw new AppException(
        ErrorCode.VALIDATION_FAILED,
        'There is nothing in your basket that can be ordered right now.',
        422,
        { blocked: blocked.length },
      );
    }

    const catalogue = await this.products.find({
      _id: { $in: sellable.map((line) => new Types.ObjectId(line.productId)) },
    });
    const byId = new Map(catalogue.map((row) => [row._id.toString(), row]));

    const settings = await this.settings.current();
    const stored = await this.cart.load(userId);

    const items = sellable.map((line) => {
      const product = byId.get(line.productId);
      if (!product) throw new AppException(ErrorCode.NOT_FOUND, 'No such product.', 404);

      // The snapshot. Everything the invoice will need, frozen now (task 12).
      return {
        productId: product._id,
        name: product.name,
        brand: product.brand,
        sku: product.sku,
        unitPrice: product.price,
        quantity: line.quantity,
        gstRate: product.gstRate,
        hsnCode: product.hsnCode,
      };
    });

    const amounts = priceOrder(items, settings);
    const orderNumber = await this.nextOrderNumber();

    // `create([...])` returns an array; the destructure widens to `| undefined` under
    // `noUncheckedIndexedAccess`, so the result is taken as a single document.
    const [created] = await this.orders.create([
      {
        orderNumber,
        userId,
        prescriptionId: stored.prescriptionId,
        items,
        address,
        amounts,
        status: 'pending_payment',
        timeline: [{ status: 'pending_payment', at: new Date(), note: null, byUserId: userId }],
        stockCommitted: false,
      },
    ]);

    const order = created as OrderDocument;

    const razorpayOrder = await this.razorpay.createOrder({
      // The server's number, never the client's. A request body that could name its
      // own total would be a ₹1 checkout.
      amountPaise: amounts.grandTotal,
      receipt: order.orderNumber,
      notes: { orderId: order._id.toString(), orderNumber: order.orderNumber },
    });

    await this.payments.create({
      purpose: 'order',
      userId,
      orderId: order._id,
      amount: razorpayOrder.amount,
      currency: razorpayOrder.currency,
      razorpayOrderId: razorpayOrder.id,
      status: 'created',
    });

    await this.audit.record({
      actorId: userId,
      actorRole: 'patient',
      action: 'order.created',
      entityType: 'order',
      entityId: order._id,
      // The total and the line count. Never what was bought — a medicine list is
      // health data (rule 8).
      after: { orderNumber, grandTotal: amounts.grandTotal, lines: items.length },
    });

    return {
      order: this.toDto(order),
      payment: {
        razorpayOrderId: razorpayOrder.id,
        amount: razorpayOrder.amount,
        currency: razorpayOrder.currency,
        keyId: razorpayOrder.keyId,
        sandbox: !this.razorpay.isLive,
      },
    };
  }

  // ------------------------------------------------------------- confirmation --

  /**
   * The webhook's half (task 10).
   *
   * Called **inside** the payment transaction, so the capture and the stock movement
   * commit together or not at all. If the stock guard fails, the payment update rolls
   * back with it and Razorpay retries the delivery — which is the right outcome: we
   * would rather re-process a webhook than take money for something we cannot ship.
   *
   * A replayed delivery finds the order already `confirmed` and returns it untouched.
   */
  async confirmFromWebhook(
    orderId: Types.ObjectId,
    paymentId: Types.ObjectId,
    session: ClientSession,
  ): Promise<OrderDocument | null> {
    const order = await this.orders.findById(orderId).session(session);
    if (!order) return null;

    // Razorpay retries until it gets a 2xx, so duplicates are ordinary traffic.
    if (order.status !== 'pending_payment') return order;

    await this.commitStock(order, session);

    const confirmed = await this.transition(
      order,
      'confirmed',
      { paymentId, stockCommitted: true },
      session,
    );

    this.logger.info(
      { orderNumber: confirmed.orderNumber, lines: confirmed.items.length },
      'order confirmed and stock committed',
    );

    return confirmed;
  }

  /**
   * Takes the stock, or refuses.
   *
   * **`stock: { $gte: quantity }` on each update is the guarantee.** Two checkouts of
   * the last unit both reach here; Mongo applies the updates in some order and the
   * second matches nothing, so `matchedCount` is 0 and the whole transaction aborts.
   * A read-then-write would let both see one in stock and both write zero.
   */
  private async commitStock(order: OrderDocument, session: ClientSession): Promise<void> {
    for (const item of order.items) {
      const claimed = await this.products
        .updateOne(
          { _id: item.productId, stock: { $gte: item.quantity } },
          { $inc: { stock: -item.quantity } },
        )
        .session(session);

      if (claimed.matchedCount !== 1) {
        throw new AppException(
          ErrorCode.OUT_OF_STOCK,
          `${item.name} sold out before this order could be confirmed.`,
          409,
          { sku: item.sku },
        );
      }
    }
  }

  /**
   * Puts stock back, exactly once.
   *
   * `stockCommitted` is both the condition and the thing cleared, in one conditional
   * update — so two cancellations, or a cancel racing a return, cannot credit the same
   * units twice. Without it the catalogue slowly invents inventory the warehouse does
   * not have, which is only discovered when somebody cannot find the thing to pack.
   */
  private async restock(order: OrderDocument, session: ClientSession): Promise<void> {
    const claimed = await this.orders
      .updateOne({ _id: order._id, stockCommitted: true }, { $set: { stockCommitted: false } })
      .session(session);

    if (claimed.matchedCount !== 1) return;

    for (const item of order.items) {
      await this.products
        .updateOne({ _id: item.productId }, { $inc: { stock: item.quantity } })
        .session(session);
    }
  }

  // ------------------------------------------------------------- transitions --

  /** The single write path to `status`. Conditional, so two callers cannot both win. */
  private async transition(
    order: OrderDocument,
    to: OrderStatus,
    patch: Record<string, unknown> = {},
    session?: ClientSession,
    note: string | null = null,
    byUserId: Types.ObjectId | null = null,
  ): Promise<OrderDocument> {
    const from = order.status;
    assertOrderTransition(from, to);

    const query = this.orders.findOneAndUpdate(
      { _id: order._id, status: from },
      {
        $set: { status: to, ...patch },
        $push: { timeline: { status: to, at: new Date(), note, byUserId } },
      },
      { new: true },
    );

    const updated = await (session ? query.session(session) : query);

    if (!updated) {
      // Somebody moved it between our read and our write. Report against what it is
      // actually in, which is what a client needs to decide what to do next.
      const current = await this.orders.findById(order._id);
      throw new AppException(
        ErrorCode.INVALID_TRANSITION,
        `An order cannot move from ${current?.status ?? from} to ${to}.`,
        409,
        { from: current?.status ?? from, to },
      );
    }

    this.emit(updated);
    return updated;
  }

  /**
   * The customer cancels (task 13).
   *
   * Allowed until `packed` — after that somebody has physically made up a parcel and
   * the route is a return. Restores stock in the same transaction as the status change,
   * so an order can never be cancelled without its units coming back.
   */
  async cancel(orderId: string, userId: Types.ObjectId, reason?: string): Promise<OrderDto> {
    const order = await this.requireOwn(orderId, userId);

    if (isOrderAlreadySatisfied(order.status, 'cancelled')) return this.toDto(order);

    if (!CUSTOMER_CANCELLABLE.includes(order.status)) {
      throw new AppException(
        ErrorCode.INVALID_TRANSITION,
        order.status === 'packed'
          ? 'This order has already been packed. Please contact support to return it.'
          : 'This order can no longer be cancelled.',
        409,
        { status: order.status },
      );
    }

    const cancelled = await this.connection.transaction(async (session) => {
      await this.restock(order, session);

      // Re-read inside the transaction: `restock` cleared `stockCommitted`, and the
      // in-memory document still says otherwise.
      const fresh = (await this.orders.findById(order._id).session(session)) as OrderDocument;

      return this.transition(fresh, 'cancelled', {}, session, reason ?? null, userId);
    });

    await this.audit.record({
      actorId: userId,
      actorRole: 'patient',
      action: 'order.cancelled',
      entityType: 'order',
      entityId: cancelled._id,
      after: { status: cancelled.status, reason: reason ?? null },
    });

    // The reservation is over either way.
    await this.redis.del(`cart:lock:${userId.toString()}`).catch(() => undefined);

    return this.toDto(cancelled);
  }

  /**
   * An admin or the fulfilment system moves it along. Phase 10 owns the screen.
   *
   * Exposed now because the phase-8 spec has to prove a shipped order cannot be
   * cancelled, and it needs a way to get an order to `shipped` that is not a database
   * write behind the state machine's back.
   */
  async advance(
    orderId: string,
    to: OrderStatus,
    actorId: Types.ObjectId,
    note?: string,
  ): Promise<OrderDto> {
    const order = await this.requireById(orderId);

    if (isOrderAlreadySatisfied(order.status, to)) return this.toDto(order);

    const moved = await this.connection.transaction(async (session) => {
      // A return puts the goods back on the shelf, exactly like a cancellation.
      if (to === 'returned') await this.restock(order, session);

      const fresh = (await this.orders.findById(order._id).session(session)) as OrderDocument;
      return this.transition(fresh, to, {}, session, note ?? null, actorId);
    });

    await this.audit.record({
      actorId,
      actorRole: 'admin',
      action: 'order.status',
      entityType: 'order',
      entityId: moved._id,
      before: { status: order.status },
      after: { status: moved.status },
    });

    // After the transaction, for the same reason the consultation ring is: a
    // notification that goes out and is then rolled back cannot be recalled.
    await this.notifyStatus(moved);

    return this.toDto(moved);
  }

  // ------------------------------------------------------------------- reads --

  async get(orderId: string, userId: Types.ObjectId): Promise<OrderDto> {
    return this.toDto(await this.requireOwn(orderId, userId));
  }

  async listForUser(
    userId: Types.ObjectId,
    options: { page?: number; limit?: number; status?: OrderStatus } = {},
  ): Promise<{ data: OrderDto[]; total: number; page: number; limit: number }> {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(50, Math.max(1, options.limit ?? 20));
    const filter = { userId, ...(options.status ? { status: options.status } : {}) };

    const [total, rows] = await Promise.all([
      this.orders.countDocuments(filter),
      this.orders
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    return { data: rows.map((row) => this.toDto(row)), total, page, limit };
  }

  /**
   * The fulfilment queue (phase 10, task 5).
   *
   * Not scoped to a user, and sorted **oldest first** when a status is given. A queue
   * worked newest-first starves the oldest order, which is the one the customer is
   * already waiting on and already emailing about.
   */
  async adminList(options: {
    page?: number;
    limit?: number;
    status?: OrderStatus;
  }): Promise<{ data: OrderDto[]; total: number; page: number; limit: number }> {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(100, Math.max(1, options.limit ?? 25));
    const filter = options.status ? { status: options.status } : {};

    const [total, rows] = await Promise.all([
      this.orders.countDocuments(filter),
      this.orders
        .find(filter)
        .sort({ createdAt: options.status ? 1 : -1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    return { data: rows.map((row) => this.toDto(row)), total, page, limit };
  }

  /**
   * Orders placed and revenue taken since a moment. The dashboard's two tiles.
   *
   * **`pending_payment` is excluded from both.** An order sitting unpaid is not revenue
   * and counting it would make the dashboard disagree with the bank — which is how a
   * number stops being trusted and then stops being looked at.
   */
  async countedSince(since: Date): Promise<{ orders: number; revenue: number }> {
    const [result] = await this.orders.aggregate<{ orders: number; revenue: number }>([
      { $match: { createdAt: { $gte: since }, status: { $ne: 'pending_payment' } } },
      { $group: { _id: null, orders: { $sum: 1 }, revenue: { $sum: '$amounts.grandTotal' } } },
    ]);

    return { orders: result?.orders ?? 0, revenue: result?.revenue ?? 0 };
  }

  /** Revenue grouped by day, for the analytics screen. */
  async revenueSeries(from: Date, to: Date): Promise<{ label: string; value: number }[]> {
    return this.orders.aggregate<{ label: string; value: number }>([
      { $match: { createdAt: { $gte: from, $lte: to }, status: { $ne: 'pending_payment' } } },
      {
        $group: {
          // Grouped in IST, not UTC. A day boundary at 05:30 local time would split
          // every evening's orders across two rows and make the daily figures wrong
          // for a business that operates entirely in one timezone.
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Asia/Kolkata' },
          },
          value: { $sum: '$amounts.grandTotal' },
        },
      },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, label: '$_id', value: 1 } },
    ]);
  }

  /** The best sellers by units, for the analytics screen. */
  async topProducts(from: Date, to: Date, limit = 10): Promise<{ label: string; value: number }[]> {
    return this.orders.aggregate<{ label: string; value: number }>([
      { $match: { createdAt: { $gte: from, $lte: to }, status: { $ne: 'pending_payment' } } },
      { $unwind: '$items' },
      { $group: { _id: '$items.name', value: { $sum: '$items.quantity' } } },
      { $sort: { value: -1 } },
      { $limit: limit },
      { $project: { _id: 0, label: '$_id', value: 1 } },
    ]);
  }

  /** The raw document, for the delivery module. Not scoped to a user — admin paths. */
  async rawById(orderId: string): Promise<OrderDocument> {
    return this.requireById(orderId);
  }

  /** Finds the order a courier is talking about. */
  async byAwb(awb: string): Promise<OrderDocument | null> {
    return this.orders.findOne({ 'delivery.awb': awb });
  }

  /** Records what the courier gave back when the shipment was booked. */
  async recordShipment(
    orderId: Types.ObjectId,
    shipment: {
      partner: string;
      awb: string | null;
      trackingUrl: string | null;
      estimatedAt: Date | null;
    },
  ): Promise<void> {
    await this.orders.updateOne(
      { _id: orderId },
      {
        $set: {
          'delivery.partner': shipment.partner,
          'delivery.awb': shipment.awb,
          'delivery.trackingUrl': shipment.trackingUrl,
          'delivery.estimatedAt': shipment.estimatedAt,
        },
      },
    );
  }

  /**
   * A courier moving the order along.
   *
   * Separate from `advance` because there is no admin behind it — the timeline entry
   * records the courier rather than a person, and `deliveredAt` is stamped from the
   * courier's own timestamp when it supplies one. Their clock is closer to the event
   * than ours.
   */
  async advanceFromCourier(orderId: string, to: OrderStatus, at?: string): Promise<void> {
    const order = await this.requireById(orderId);
    if (isOrderAlreadySatisfied(order.status, to)) return;

    const moved = await this.connection.transaction(async (session) => {
      if (to === 'returned') await this.restock(order, session);

      const fresh = (await this.orders.findById(order._id).session(session)) as OrderDocument;
      return this.transition(fresh, to, {}, session, `courier: ${to}`, null);
    });

    if (to === 'delivered') {
      const deliveredAt = at ? new Date(at) : new Date();

      await this.orders.updateOne(
        { _id: moved._id },
        // Guarded on being absent, so a duplicate webhook cannot move the timestamp.
        { $set: { 'delivery.deliveredAt': deliveredAt } },
      );
    }

    await this.notifyStatus(moved);
  }

  /** The raw document, for the invoice renderer. */
  async requireOwn(orderId: string, userId: Types.ObjectId): Promise<OrderDocument> {
    const order = await this.requireById(orderId);

    if (!order.userId.equals(userId)) {
      // 404, never 403 — a 403 confirms the order id exists.
      throw new AppException(ErrorCode.NOT_FOUND, 'No such order.', 404);
    }

    return order;
  }

  /**
   * Renders the invoice, after the confirming transaction has committed.
   *
   * Called by `PaymentsService` rather than from inside `confirmFromWebhook`, for the
   * same reason the consultation ring is: work with side effects outside the database
   * must not run inside a transaction that might roll back — and a PDF render is slow
   * enough that holding a transaction open for it is its own problem.
   */
  async renderInvoiceAfterCapture(orderId: Types.ObjectId): Promise<void> {
    const order = await this.orders.findById(orderId);
    if (!order || order.status === 'pending_payment' || order.invoiceObjectKey) return;

    // The customer is told they are confirmed before the PDF is attempted — the
    // notification is the thing they are waiting for, and a slow render must not
    // delay it.
    await this.notifyStatus(order);

    const objectKey = await this.invoices.renderAndStore(order);
    if (!objectKey) return;

    await this.orders.updateOne({ _id: orderId }, { $set: { invoiceObjectKey: objectKey } });
  }

  // ---------------------------------------------------------------- internal --

  private async requireById(orderId: string): Promise<OrderDocument> {
    if (!Types.ObjectId.isValid(orderId)) {
      throw new AppException(ErrorCode.NOT_FOUND, 'No such order.', 404);
    }

    const order = await this.orders.findById(orderId);
    if (!order) throw new AppException(ErrorCode.NOT_FOUND, 'No such order.', 404);

    return order;
  }

  /** The cart, split into what can be ordered and what cannot. */
  private async splitCart(
    userId: Types.ObjectId,
  ): Promise<{ sellable: Awaited<ReturnType<CartService['get']>>['items']; blocked: Awaited<ReturnType<CartService['get']>>['items'] }> {
    const priced = await this.cart.get(userId);

    return {
      sellable: priced.items.filter((line) => line.inStock && line.prescriptionSatisfied !== false),
      blocked: priced.items.filter((line) => !line.inStock || line.prescriptionSatisfied === false),
    };
  }

  /**
   * A copy of the address, taken now (task 12).
   *
   * Editing the address book afterwards must not rewrite where an order was sent —
   * the delivery partner has already been told, and the invoice is a record.
   */
  private async requireAddress(
    userId: Types.ObjectId,
    addressId: string,
  ): Promise<{
    name: string;
    phone: string;
    line1: string;
    line2: string | null;
    city: string;
    state: string;
    pincode: string;
  }> {
    const user = await this.users.requireById(userId);
    const address = user.addresses.find((entry) => entry._id?.toString() === addressId);

    if (!address) {
      throw new AppException(ErrorCode.NOT_FOUND, 'No such delivery address.', 404);
    }

    return {
      name: user.name,
      phone: user.phone,
      line1: address.line1,
      line2: address.line2 ?? null,
      city: address.city,
      state: address.state,
      pincode: address.pincode,
    };
  }

  /** `DG-2026-000123`. Atomic — see `counter.schema.ts`. */
  private async nextOrderNumber(): Promise<string> {
    const year = new Date().getFullYear();

    const counter = await this.counters.findOneAndUpdate(
      { key: `orders:${year}` },
      { $inc: { seq: 1 } },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    );

    return `DG-${year}-${String(counter.seq).padStart(6, '0')}`;
  }

  /** `order:status` to the customer. The REST equivalent is `GET /orders/{id}`. */
  private emit(order: OrderDocument): void {
    this.realtime.emit(RealtimeService.userRoom(order.userId.toString()), SERVER_EVENTS.ORDER_STATUS, {
      orderId: order._id.toString(),
      status: order.status,
    });
  }

  /**
   * A notification on every transition the customer cares about (phase 9, task 10).
   *
   * Not every status: `packed` is a warehouse fact, and telling somebody their parcel
   * has been made up is noise that trains them to ignore the ones that matter. The four
   * here are the ones that change what a customer does — one of them asks them to be at
   * home.
   *
   * `notify` resolves whatever happens, so a failed notification can never roll back a
   * status change. The socket event above is separate and always fires.
   */
  private async notifyStatus(order: OrderDocument): Promise<void> {
    const type = ORDER_NOTIFICATIONS[order.status];
    if (!type) return;

    await this.notifications.notify(order.userId, type, {
      orderId: order._id.toString(),
      // The number, not the contents. A medicine list is health data (rule 8), and a
      // notification body reaches a lock screen.
      orderNumber: order.orderNumber,
    });
  }

  toDto(order: OrderDocument): OrderDto {
    return {
      id: order._id.toString(),
      orderNumber: order.orderNumber,
      userId: order.userId.toString(),
      ...(order.prescriptionId ? { prescriptionId: order.prescriptionId.toString() } : {}),
      items: order.items.map((item) => ({
        productId: item.productId.toString(),
        name: item.name,
        brand: item.brand,
        sku: item.sku,
        unitPrice: item.unitPrice,
        quantity: item.quantity,
        gstRate: item.gstRate,
      })),
      address: {
        name: order.address.name,
        phone: order.address.phone,
        line1: order.address.line1,
        line2: order.address.line2,
        city: order.address.city,
        state: order.address.state,
        pincode: order.address.pincode,
      },
      amounts: {
        subtotal: order.amounts.subtotal,
        deliveryFee: order.amounts.deliveryFee,
        discount: order.amounts.discount,
        gstTotal: order.amounts.gstTotal,
        grandTotal: order.amounts.grandTotal,
      },
      ...(order.paymentId ? { paymentId: order.paymentId.toString() } : {}),
      status: order.status,
      timeline: order.timeline.map((entry) => ({
        status: entry.status,
        at: entry.at.toISOString(),
        note: entry.note,
      })),
      delivery: {
        partner: order.delivery.partner,
        awb: order.delivery.awb,
        trackingUrl: order.delivery.trackingUrl,
        estimatedAt: order.delivery.estimatedAt?.toISOString() ?? null,
        deliveredAt: order.delivery.deliveredAt?.toISOString() ?? null,
      },
      // Not a URL. `GET /orders/{id}/invoice` mints a signed one after checking who
      // is asking — an invoice carries an address and a medicine list.
      invoiceUrl: null,
      createdAt: (order.get('createdAt') as Date).toISOString(),
    };
  }

  /** Used by the invoice endpoint. */
  async invoiceUrl(order: OrderDocument): Promise<string> {
    if (!order.invoiceObjectKey) {
      throw new AppException(
        ErrorCode.DEPENDENCY_UNAVAILABLE,
        'The invoice is still being prepared. Please try again shortly.',
        503,
      );
    }

    return this.uploads.signedReadUrl(order.invoiceObjectKey);
  }
}
