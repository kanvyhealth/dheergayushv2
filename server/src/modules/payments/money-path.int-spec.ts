import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose, { Connection, Model, Types } from 'mongoose';

import { Payment, PaymentSchema } from './payment.schema';
import { Refund, RefundSchema } from './refund.schema';
import {
  FollowUpPlan,
  FollowUpPlanSchema,
} from '../consultations/follow-up-plan.schema';

/**
 * The concurrency guarantees, against a real database.
 *
 * These four are the failure modes CLAUDE.md names, and **none of them can be tested
 * with a fake model**. A unique index, a conditional update's match count and a
 * transaction are all properties of MongoDB; asserting them against an in-memory stand-in
 * proves the stand-in behaves as expected and says nothing about production.
 *
 * So this file talks to the replica set that `docker compose up -d` provides. It fails
 * loudly rather than skipping when the database is absent: a silent skip is exactly how
 * a guarantee evaporates between the day it was written and the day it mattered.
 *
 * It uses its own database name so a run never touches development data.
 */

const SOURCE_URI =
  process.env['MONGODB_URI'] ??
  'mongodb://localhost:27017/dheergayush?replicaSet=rs0&directConnection=true';

/** `dheergayush` → `dheergayush_inttest`, keeping every query parameter. */
function testUri(uri: string): string {
  return uri.replace(/\/([^/?]+)(\?|$)/, '/$1_inttest$2');
}

let connection: Connection;
let payments: Model<Payment>;
let refunds: Model<Refund>;
let plans: Model<FollowUpPlan>;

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
      'MongoDB is not running as a replica set. Transactions are required (spec P6) ' +
        'and fail outright on a standalone mongod. Run `docker compose up -d`.',
    );
  }

  payments = connection.model(Payment.name, PaymentSchema);
  refunds = connection.model(Refund.name, RefundSchema);
  plans = connection.model(FollowUpPlan.name, FollowUpPlanSchema);

  // The guards under test *are* the indexes. Without this the collection has none and
  // every assertion below would pass for the wrong reason.
  await Promise.all([payments.syncIndexes(), refunds.syncIndexes(), plans.syncIndexes()]);
}, 30_000);

afterAll(async () => {
  await connection?.dropDatabase().catch(() => undefined);
  await connection?.close().catch(() => undefined);
});

beforeEach(async () => {
  await Promise.all([payments.deleteMany({}), refunds.deleteMany({}), plans.deleteMany({})]);
});

function isDuplicateKey(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000;
}

// ------------------------------------------------------------------- refunds --

describe('the refund double-guard is the unique index', () => {
  it('two concurrent refunds for one consultation: exactly one survives', async () => {
    const consultationId = new Types.ObjectId();
    const paymentId = new Types.ObjectId();

    const attempt = (): Promise<unknown> =>
      refunds.create({
        paymentId,
        consultationId,
        amount: 49_900,
        reason: 'doctor_no_show',
        status: 'pending',
      });

    // Issued together, as a timeout sweeper and a doctor's reject arriving in the same
    // second would be. An `if (alreadyRefunded)` check would let both through: both read
    // "no refund yet" before either writes.
    const results = await Promise.allSettled([attempt(), attempt()]);

    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(isDuplicateKey((rejected[0] as PromiseRejectedResult).reason)).toBe(true);

    expect(await refunds.countDocuments({ consultationId })).toBe(1);
  });

  it('holds under ten simultaneous attempts', async () => {
    const consultationId = new Types.ObjectId();
    const paymentId = new Types.ObjectId();

    const results = await Promise.allSettled(
      Array.from({ length: 10 }, () =>
        refunds.create({
          paymentId,
          consultationId,
          amount: 49_900,
          reason: 'cancelled',
          status: 'pending',
        }),
      ),
    );

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(await refunds.countDocuments({ consultationId })).toBe(1);
  });

  it('is sparse — many refunds with no consultation coexist', async () => {
    // Store refunds (phase 8) carry an `orderId` and no `consultationId`. A plain unique
    // index would collide them all on `null`, which is why the index is sparse.
    const paymentId = new Types.ObjectId();

    for (let index = 0; index < 3; index += 1) {
      await refunds.create({
        paymentId,
        orderId: new Types.ObjectId(),
        amount: 100,
        reason: 'order_returned',
        status: 'pending',
      });
    }

    expect(await refunds.countDocuments({})).toBe(3);
  });

  it('does not stop two different consultations being refunded', async () => {
    const paymentId = new Types.ObjectId();

    await refunds.create({
      paymentId,
      consultationId: new Types.ObjectId(),
      amount: 100,
      reason: 'cancelled',
      status: 'pending',
    });
    await refunds.create({
      paymentId,
      consultationId: new Types.ObjectId(),
      amount: 100,
      reason: 'cancelled',
      status: 'pending',
    });

    expect(await refunds.countDocuments({})).toBe(2);
  });
});

// ------------------------------------------------------------------ webhooks --

describe('webhook idempotency is the unique index on razorpayPaymentId', () => {
  it('a duplicate payment.captured cannot produce a second capture', async () => {
    const order = `order_${new Types.ObjectId().toString()}`;
    await payments.create({
      purpose: 'consultation',
      userId: new Types.ObjectId(),
      consultationId: new Types.ObjectId(),
      amount: 49_900,
      razorpayOrderId: order,
      status: 'created',
    });

    const razorpayPaymentId = `pay_${new Types.ObjectId().toString()}`;

    // Both deliveries claim the payment conditionally on `status: 'created'`. Razorpay
    // retries until it gets a 2xx, so two arriving together is ordinary traffic.
    const claim = (): Promise<unknown> =>
      payments.findOneAndUpdate(
        { razorpayOrderId: order, status: 'created' },
        { $set: { status: 'captured', razorpayPaymentId } },
        { new: true },
      );

    const results = await Promise.allSettled([claim(), claim()]);
    const winners = results.filter(
      (result) => result.status === 'fulfilled' && result.value !== null,
    );

    // Exactly one delivery moved it. The other either matched nothing or collided on
    // the unique index — both are "already handled".
    expect(winners.length).toBeLessThanOrEqual(1);
    expect(await payments.countDocuments({ razorpayPaymentId })).toBe(1);

    const settled = await payments.findOne({ razorpayOrderId: order });
    expect(settled?.status).toBe('captured');
  });

  it('two different orders cannot share one razorpayPaymentId', async () => {
    const razorpayPaymentId = `pay_${new Types.ObjectId().toString()}`;

    await payments.create({
      purpose: 'consultation',
      userId: new Types.ObjectId(),
      amount: 100,
      razorpayOrderId: 'order_a',
      razorpayPaymentId,
      status: 'captured',
    });

    await expect(
      payments.create({
        purpose: 'consultation',
        userId: new Types.ObjectId(),
        amount: 100,
        razorpayOrderId: 'order_b',
        razorpayPaymentId,
        status: 'captured',
      }),
    ).rejects.toSatisfy(isDuplicateKey);
  });

  it('is sparse — many uncaptured payments coexist', async () => {
    for (let index = 0; index < 3; index += 1) {
      await payments.create({
        purpose: 'consultation',
        userId: new Types.ObjectId(),
        amount: 100,
        razorpayOrderId: `order_${index}`,
        status: 'created',
      });
    }

    expect(await payments.countDocuments({ razorpayPaymentId: null })).toBe(3);
  });
});

// ------------------------------------------------------------- follow-up plan --

describe('the follow-up counter holds under concurrency', () => {
  async function planWithOneCallLeft(): Promise<Types.ObjectId> {
    const plan = await plans.create({
      patientId: new Types.ObjectId(),
      doctorId: new Types.ObjectId(),
      sourceConsultationId: new Types.ObjectId(),
      totalFreeCalls: 3,
      usedFreeCalls: 2,
      expiresAt: new Date(Date.now() + 86_400_000),
      status: 'active',
    });
    return plan._id;
  }

  /** The claim exactly as `ConsultationsService.consumeFreeCall` issues it. */
  function claim(planId: Types.ObjectId): Promise<{ matchedCount: number }> {
    return plans.updateOne(
      {
        _id: planId,
        expiresAt: { $gt: new Date() },
        $expr: { $lt: ['$usedFreeCalls', '$totalFreeCalls'] },
      },
      { $inc: { usedFreeCalls: 1 } },
    );
  }

  it('two simultaneous bookings with one call left: exactly one wins', async () => {
    const planId = await planWithOneCallLeft();

    const [first, second] = await Promise.all([claim(planId), claim(planId)]);
    const winners = [first, second].filter((result) => result.matchedCount === 1);

    expect(winners).toHaveLength(1);
    expect((await plans.findById(planId))?.usedFreeCalls).toBe(3);
  });

  it('ten simultaneous bookings with one call left: still exactly one', async () => {
    const planId = await planWithOneCallLeft();

    const results = await Promise.all(Array.from({ length: 10 }, () => claim(planId)));

    expect(results.filter((result) => result.matchedCount === 1)).toHaveLength(1);
    // Never past the total. A read-modify-write would land anywhere between 3 and 12.
    expect((await plans.findById(planId))?.usedFreeCalls).toBe(3);
  });

  it('three simultaneous bookings on a fresh plan all succeed, a fourth does not', async () => {
    const plan = await plans.create({
      patientId: new Types.ObjectId(),
      doctorId: new Types.ObjectId(),
      sourceConsultationId: new Types.ObjectId(),
      totalFreeCalls: 3,
      usedFreeCalls: 0,
      expiresAt: new Date(Date.now() + 86_400_000),
      status: 'active',
    });

    const results = await Promise.all(Array.from({ length: 4 }, () => claim(plan._id)));

    expect(results.filter((result) => result.matchedCount === 1)).toHaveLength(3);
    expect((await plans.findById(plan._id))?.usedFreeCalls).toBe(3);
  });

  it('an expired plan cannot be spent, however many calls remain', async () => {
    const plan = await plans.create({
      patientId: new Types.ObjectId(),
      doctorId: new Types.ObjectId(),
      sourceConsultationId: new Types.ObjectId(),
      totalFreeCalls: 3,
      usedFreeCalls: 0,
      // Expired one second ago. `status` still says active, which is exactly why the
      // booking query checks `expiresAt` rather than trusting the cached field.
      expiresAt: new Date(Date.now() - 1_000),
      status: 'active',
    });

    expect((await claim(plan._id)).matchedCount).toBe(0);
    expect((await plans.findById(plan._id))?.usedFreeCalls).toBe(0);
  });

  it('one completed consultation grants at most one plan', async () => {
    const sourceConsultationId = new Types.ObjectId();
    const base = {
      patientId: new Types.ObjectId(),
      doctorId: new Types.ObjectId(),
      sourceConsultationId,
      totalFreeCalls: 3,
      usedFreeCalls: 0,
      expiresAt: new Date(Date.now() + 86_400_000),
      status: 'active' as const,
    };

    // A retried `complete` must not mint a second three free calls.
    const grant = (): Promise<unknown> =>
      plans.updateOne({ sourceConsultationId }, { $setOnInsert: base }, { upsert: true });

    await Promise.allSettled([grant(), grant()]);

    expect(await plans.countDocuments({ sourceConsultationId })).toBe(1);
  });
});

// ------------------------------------------------------------- transactions --

describe('the replica set really does transactions', () => {
  it('rolls back both writes when one fails', async () => {
    // This is the property spec P6 depends on and the reason `docker compose` runs a
    // replica set rather than a standalone mongod. A standalone accepts the connection
    // and fails at the first `startSession`, which would surface as "payments randomly
    // stop working" rather than as a config error.
    const session = await connection.startSession();
    const orderId = `order_${new Types.ObjectId().toString()}`;

    try {
      await session.withTransaction(async () => {
        await payments.create(
          [
            {
              purpose: 'consultation',
              userId: new Types.ObjectId(),
              amount: 100,
              razorpayOrderId: orderId,
              status: 'created',
            },
          ],
          { session },
        );

        throw new Error('deliberate failure after the first write');
      });
    } catch {
      // Expected.
    } finally {
      await session.endSession();
    }

    expect(await payments.countDocuments({ razorpayOrderId: orderId })).toBe(0);
  });
});
