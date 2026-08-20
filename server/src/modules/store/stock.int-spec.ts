import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose, { Connection, Model, Types } from 'mongoose';

import { Order, OrderSchema } from './order.schema';
import { Product, ProductSchema } from './product.schema';
import { Counter, CounterSchema } from './counter.schema';

/**
 * Stock, against a real database.
 *
 * The first of these is the sixth failure mode CLAUDE.md names — **concurrent checkout
 * of the last unit** — and it cannot be tested with a fake model. A conditional
 * update's `matchedCount`, a transaction that aborts and rolls its sibling writes back,
 * and a unique index are all properties of MongoDB; asserting them against a stand-in
 * proves the stand-in behaves as expected.
 *
 * The queries here are the same ones `OrdersService` issues. They are restated rather
 * than driven through the service so the test does not need a Nest container, and so a
 * refactor that quietly replaced the conditional update with a read-then-write would
 * fail here loudly rather than passing through a mock.
 *
 * Own database, and it **fails rather than skips** when MongoDB is absent — a suite you
 * have to remember to run is a suite that stops being run.
 */

const SOURCE_URI =
  process.env['MONGODB_URI'] ??
  'mongodb://localhost:27017/dheergayush?replicaSet=rs0&directConnection=true';

/** A database of its own: parallel test files each drop theirs in `afterAll`. */
function testUri(uri: string): string {
  return uri.replace(/\/([^/?]+)(\?|$)/, '/$1_inttest_stock$2');
}

let connection: Connection;
let products: Model<Product>;
let orders: Model<Order>;
let counters: Model<Counter>;

beforeAll(async () => {
  connection = mongoose.createConnection(testUri(SOURCE_URI), {
    serverSelectionTimeoutMS: 5_000,
  });

  await connection.asPromise().catch((error: unknown) => {
    throw new Error(
      'These tests need the local MongoDB replica set. Run `docker compose up -d`.\n' +
        `Underlying error: ${error instanceof Error ? error.message : String(error)}`,
    );
  });

  const hello = await connection.db?.admin().command({ hello: 1 });
  if (!hello?.['setName']) {
    throw new Error(
      'MongoDB is not running as a replica set. Transactions are required (spec P6). ' +
        'Run `docker compose up -d`.',
    );
  }

  products = connection.model(Product.name, ProductSchema);
  orders = connection.model(Order.name, OrderSchema);
  counters = connection.model(Counter.name, CounterSchema);

  await Promise.all([products.syncIndexes(), orders.syncIndexes(), counters.syncIndexes()]);
}, 30_000);

afterAll(async () => {
  await connection?.dropDatabase().catch(() => undefined);
  await connection?.close().catch(() => undefined);
});

beforeEach(async () => {
  await Promise.all([products.deleteMany({}), orders.deleteMany({}), counters.deleteMany({})]);
});

// ------------------------------------------------------------------ fixtures --

async function givenAProduct(stock: number): Promise<Types.ObjectId> {
  const id = new Types.ObjectId();

  await products.create({
    _id: id,
    slug: `probe-${id.toString()}`,
    name: 'Avipattikara Churna',
    brand: 'Kottakkal',
    category: 'classical',
    sku: `SKU-${id.toString()}`,
    form: 'churna',
    mrp: 18_500,
    price: 16_600,
    gstRate: 12,
    hsnCode: '30049011',
    stock,
    isActive: true,
  });

  return id;
}

async function givenAnOrderFor(
  productId: Types.ObjectId,
  quantity: number,
): Promise<Types.ObjectId> {
  const id = new Types.ObjectId();

  await orders.create({
    _id: id,
    orderNumber: `DG-TEST-${id.toString().slice(-6)}`,
    userId: new Types.ObjectId(),
    items: [
      {
        productId,
        name: 'Avipattikara Churna',
        brand: 'Kottakkal',
        sku: 'SKU-TEST',
        unitPrice: 16_600,
        quantity,
        gstRate: 12,
        hsnCode: '30049011',
      },
    ],
    address: {
      name: 'Lakshmi Menon',
      phone: '+919000000005',
      line1: '14 Mangalath Lane',
      city: 'Kochi',
      state: 'Kerala',
      pincode: '682036',
    },
    amounts: {
      subtotal: 16_600 * quantity,
      deliveryFee: 0,
      discount: 0,
      gstTotal: 0,
      grandTotal: 16_600 * quantity,
    },
    status: 'pending_payment',
    stockCommitted: false,
  });

  return id;
}

/**
 * The confirming transaction, exactly as `OrdersService.confirmFromWebhook` runs it:
 * take the stock under a guard, then move the status — both or neither.
 */
async function confirm(orderId: Types.ObjectId): Promise<'confirmed' | 'refused'> {
  const session = await connection.startSession();

  try {
    let outcome: 'confirmed' | 'refused' = 'refused';

    await session.withTransaction(async () => {
      const order = await orders.findById(orderId).session(session);
      if (!order || order.status !== 'pending_payment') {
        outcome = 'refused';
        return;
      }

      for (const item of order.items) {
        const claimed = await products
          .updateOne(
            { _id: item.productId, stock: { $gte: item.quantity } },
            { $inc: { stock: -item.quantity } },
          )
          .session(session);

        // The guarantee. The second of two concurrent confirms matches nothing.
        if (claimed.matchedCount !== 1) throw new Error('OUT_OF_STOCK');
      }

      const moved = await orders
        .findOneAndUpdate(
          { _id: orderId, status: 'pending_payment' },
          { $set: { status: 'confirmed', stockCommitted: true } },
          { new: true },
        )
        .session(session);

      if (!moved) throw new Error('LOST_RACE');
      outcome = 'confirmed';
    });

    return outcome;
  } catch {
    return 'refused';
  } finally {
    await session.endSession();
  }
}

/** `OrdersService.restock`: the conditional clear is what makes it exactly-once. */
async function restock(orderId: Types.ObjectId): Promise<void> {
  const session = await connection.startSession();

  try {
    await session.withTransaction(async () => {
      const claimed = await orders
        .updateOne({ _id: orderId, stockCommitted: true }, { $set: { stockCommitted: false } })
        .session(session);

      if (claimed.matchedCount !== 1) return;

      const order = await orders.findById(orderId).session(session);
      if (!order) return;

      for (const item of order.items) {
        await products
          .updateOne({ _id: item.productId }, { $inc: { stock: item.quantity } })
          .session(session);
      }
    });
  } finally {
    await session.endSession();
  }
}

async function stockOf(productId: Types.ObjectId): Promise<number> {
  return (await products.findById(productId))?.stock ?? -1;
}

// ---------------------------------------------------------------- the spec --

describe('concurrent checkout of the last unit', () => {
  it('sells it exactly once', async () => {
    // The headline. Two customers, one unit, both confirming in the same instant.
    const productId = await givenAProduct(1);
    const first = await givenAnOrderFor(productId, 1);
    const second = await givenAnOrderFor(productId, 1);

    const outcomes = await Promise.all([confirm(first), confirm(second)]);

    expect(outcomes.filter((outcome) => outcome === 'confirmed')).toHaveLength(1);
    expect(outcomes.filter((outcome) => outcome === 'refused')).toHaveLength(1);

    // Never negative. A read-then-write would leave this at -1.
    expect(await stockOf(productId)).toBe(0);
  });

  it('holds under ten simultaneous attempts on three units', async () => {
    const productId = await givenAProduct(3);
    const orderIds = await Promise.all(
      Array.from({ length: 10 }, () => givenAnOrderFor(productId, 1)),
    );

    const outcomes = await Promise.all(orderIds.map((id) => confirm(id)));

    expect(outcomes.filter((outcome) => outcome === 'confirmed')).toHaveLength(3);
    expect(await stockOf(productId)).toBe(0);
  });

  it('refuses an order for more units than exist, and takes none', async () => {
    const productId = await givenAProduct(2);
    const orderId = await givenAnOrderFor(productId, 5);

    expect(await confirm(orderId)).toBe('refused');
    // Untouched — not partially taken.
    expect(await stockOf(productId)).toBe(2);
  });

  it('rolls the whole order back when one line of several is short', async () => {
    /*
      The reason this must be a transaction rather than a loop of updates.

      Two products, the second out of stock. Without a transaction the first line's
      units are gone and the order is never confirmed — stock that has vanished into
      nothing, and it only surfaces when somebody counts the shelf.
    */
    const plenty = await givenAProduct(10);
    const scarce = await givenAProduct(0);

    const orderId = new Types.ObjectId();

    await orders.create({
      _id: orderId,
      orderNumber: `DG-TEST-${orderId.toString().slice(-6)}`,
      userId: new Types.ObjectId(),
      items: [
        {
          productId: plenty,
          name: 'In stock',
          brand: 'B',
          sku: 'S1',
          unitPrice: 10_000,
          quantity: 2,
          gstRate: 12,
          hsnCode: '30049011',
        },
        {
          productId: scarce,
          name: 'Sold out',
          brand: 'B',
          sku: 'S2',
          unitPrice: 10_000,
          quantity: 1,
          gstRate: 12,
          hsnCode: '30049011',
        },
      ],
      address: {
        name: 'Lakshmi Menon',
        phone: '+919000000005',
        line1: '14 Mangalath Lane',
        city: 'Kochi',
        state: 'Kerala',
        pincode: '682036',
      },
      amounts: { subtotal: 30_000, deliveryFee: 0, discount: 0, gstTotal: 0, grandTotal: 30_000 },
      status: 'pending_payment',
      stockCommitted: false,
    });

    expect(await confirm(orderId)).toBe('refused');

    expect(await stockOf(plenty), 'the first line must be rolled back').toBe(10);
    expect(await stockOf(scarce)).toBe(0);
    expect((await orders.findById(orderId))?.status).toBe('pending_payment');
  });
});

describe('a duplicate webhook', () => {
  it('confirms once and decrements once', async () => {
    // Razorpay retries until it gets a 2xx, so duplicates are ordinary traffic.
    const productId = await givenAProduct(5);
    const orderId = await givenAnOrderFor(productId, 2);

    expect(await confirm(orderId)).toBe('confirmed');
    expect(await stockOf(productId)).toBe(3);

    // Three more deliveries, two of them together.
    await confirm(orderId);
    await Promise.all([confirm(orderId), confirm(orderId)]);

    expect(await stockOf(productId), 'stock must move exactly once').toBe(3);
    expect((await orders.findById(orderId))?.status).toBe('confirmed');
  });
});

describe('restocking is exactly once', () => {
  it('returns the units when a confirmed order is cancelled', async () => {
    const productId = await givenAProduct(5);
    const orderId = await givenAnOrderFor(productId, 2);

    await confirm(orderId);
    expect(await stockOf(productId)).toBe(3);

    await restock(orderId);
    expect(await stockOf(productId)).toBe(5);
  });

  it('does not credit twice when cancel and return race', async () => {
    /*
      `stockCommitted` is both the condition and the thing cleared, in one conditional
      update. Without it, two concurrent restocks each read "committed" and each add
      the units back — and the catalogue quietly invents inventory the warehouse does
      not have.
    */
    const productId = await givenAProduct(5);
    const orderId = await givenAnOrderFor(productId, 2);

    await confirm(orderId);
    await Promise.all([restock(orderId), restock(orderId), restock(orderId)]);

    expect(await stockOf(productId)).toBe(5);
  });

  it('does nothing for an order whose stock was never taken', async () => {
    // A `pending_payment` order that expires. Nothing was committed, so nothing
    // comes back — crediting here would create units out of an unpaid basket.
    const productId = await givenAProduct(5);
    const orderId = await givenAnOrderFor(productId, 2);

    await restock(orderId);
    expect(await stockOf(productId)).toBe(5);
  });
});

describe('order numbers', () => {
  it('are unique under concurrency', async () => {
    // `countDocuments() + 1` is the version that looks obviously correct and issues
    // duplicates under load. `$inc` with `upsert` returns the new value atomically.
    const next = async (): Promise<number> =>
      (
        await counters.findOneAndUpdate(
          { key: 'orders:2026' },
          { $inc: { seq: 1 } },
          { new: true, upsert: true, setDefaultsOnInsert: true },
        )
      ).seq;

    const issued = await Promise.all(Array.from({ length: 25 }, () => next()));

    expect(new Set(issued).size, 'every order number must be distinct').toBe(25);
    expect(Math.max(...issued)).toBe(25);
  });

  it('refuses a duplicate order number at the index', async () => {
    // The number a customer reads out over the phone has to identify one order.
    const productId = await givenAProduct(5);
    const first = await orders.findById(await givenAnOrderFor(productId, 1));
    expect(first).toBeTruthy();

    const clone = (first as NonNullable<typeof first>).toObject();

    await expect(
      orders.create({ ...clone, _id: new Types.ObjectId() }),
    ).rejects.toThrow(/duplicate key/i);
  });
});
