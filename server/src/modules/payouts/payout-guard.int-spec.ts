import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose, { Connection, Model, Types } from 'mongoose';

import { Consultation, ConsultationSchema } from '../consultations/consultation.schema';
import { Refund, RefundSchema } from '../payments/refund.schema';
import { splitFee } from '../payments/commission';
import { DoctorPayout, DoctorPayoutSchema } from './doctor-payout.schema';

/**
 * The payout ledger, against a real database.
 *
 * Three properties here are properties of MongoDB rather than of our code, so a fake
 * model would only prove the fake behaves as expected:
 *
 * 1. **A consultation cannot be in two live payouts.** The guard is a unique multikey
 *    index, which is what makes it survive two admins clicking at the same moment —
 *    an application check reads before it writes and cannot see an uncommitted sibling.
 * 2. **Cancelled payouts coexist.** A naive `unique` on an array field indexes an empty
 *    array as one missing key, so the *second* cancelled payout ever created would
 *    collide with the first. The partial filter on `consultationIds.0` is what avoids
 *    that, and it is exactly the `unique + sparse` mistake this codebase has made three
 *    times before.
 * 3. **A refunded consultation earns nothing**, found by a `$lookup` on the payment
 *    rather than by reading `consultation.refundId` — because a manual admin refund
 *    never sets that field.
 */

const SOURCE_URI =
  process.env['MONGODB_URI'] ??
  'mongodb://localhost:27017/dheergayush?replicaSet=rs0&directConnection=true';

function testUri(uri: string): string {
  return uri.replace(/\/([^/?]+)(\?|$)/, '/$1_inttest_payouts$2');
}

let connection: Connection;
let consultations: Model<Consultation>;
let refunds: Model<Refund>;
let payouts: Model<DoctorPayout>;

const DOCTOR = new Types.ObjectId();
const PATIENT = new Types.ObjectId();
const ADMIN = new Types.ObjectId();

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

  consultations = connection.model(Consultation.name, ConsultationSchema);
  refunds = connection.model(Refund.name, RefundSchema);
  payouts = connection.model(DoctorPayout.name, DoctorPayoutSchema);

  await Promise.all([
    consultations.syncIndexes(),
    refunds.syncIndexes(),
    payouts.syncIndexes(),
  ]);
}, 30_000);

afterAll(async () => {
  await connection?.dropDatabase().catch(() => undefined);
  await connection?.close().catch(() => undefined);
});

beforeEach(async () => {
  await Promise.all([
    consultations.deleteMany({}),
    refunds.deleteMany({}),
    payouts.deleteMany({}),
  ]);
});

// ------------------------------------------------------------------ fixtures --

async function givenACompletedConsultation(options?: {
  fee?: number;
  commissionBps?: number;
  paymentId?: Types.ObjectId;
  endedAt?: Date;
  free?: boolean;
}): Promise<Types.ObjectId> {
  const id = new Types.ObjectId();
  const fee = options?.fee ?? 50_000;
  const free = options?.free ?? false;

  await consultations.create({
    _id: id,
    patientId: PATIENT,
    doctorId: DOCTOR,
    type: free ? 'follow_up' : 'paid',
    status: 'completed',
    roomId: `room_cons_${id.toString()}`,
    paymentId: options?.paymentId ?? new Types.ObjectId(),
    symptoms: '',
    timestamps: { endedAt: options?.endedAt ?? new Date() },
    snapshot: {
      doctorName: 'Dr Anjali Nair',
      doctorRegNo: 'KAB-2019-4471',
      fee: free ? 0 : fee,
    },
    // The whole point: a free follow-up has no settlement, so it earns nothing by
    // construction rather than by a filter somebody has to remember to write.
    settlement: free
      ? null
      : { commissionBps: options?.commissionBps ?? 1_500, settledAt: new Date() },
  });

  return id;
}

async function createPayout(
  consultationIds: Types.ObjectId[],
  status: 'pending' | 'paid' | 'cancelled' = 'pending',
): Promise<DoctorPayout> {
  return payouts.create({
    doctorId: DOCTOR,
    periodFrom: new Date(Date.now() - 86_400_000),
    periodTo: new Date(),
    consultationIds: status === 'cancelled' ? [] : consultationIds,
    voidedConsultationIds: status === 'cancelled' ? consultationIds : [],
    gross: 50_000,
    commission: 7_500,
    net: 42_500,
    commissionBps: 1_500,
    status,
    createdByUserId: ADMIN,
  });
}

/** The earnings pipeline, restated so a refactor that broke it fails here loudly. */
async function earningRows(): Promise<{ id: Types.ObjectId; fee: number; bps: number }[]> {
  const rows = await consultations.aggregate<{
    _id: Types.ObjectId;
    fee: number;
    bps: number;
  }>([
    {
      $match: {
        doctorId: DOCTOR,
        status: 'completed',
        settlement: { $ne: null },
        'timestamps.endedAt': { $gte: new Date(0), $lte: new Date() },
      },
    },
    {
      $lookup: {
        from: refunds.collection.name,
        localField: 'paymentId',
        foreignField: 'paymentId',
        as: 'refundRows',
      },
    },
    { $match: { refundRows: { $size: 0 } } },
    { $project: { _id: 1, fee: '$snapshot.fee', bps: '$settlement.commissionBps' } },
  ]);

  return rows.map((row) => ({ id: row._id, fee: row.fee, bps: row.bps }));
}

// ------------------------------------------------------------------- the tests --

describe('one consultation, one payout', () => {
  it('refuses a second live payout containing the same consultation', async () => {
    const consultationId = await givenACompletedConsultation();

    await createPayout([consultationId]);

    await expect(createPayout([consultationId])).rejects.toMatchObject({ code: 11000 });
  });

  it('holds when two admins batch the same consultation simultaneously', async () => {
    // The race an application-level "is it already paid?" check loses: both readers
    // see it unpaid, both write, and the practitioner is paid twice for one call.
    const consultationId = await givenACompletedConsultation();

    const attempts = await Promise.allSettled(
      Array.from({ length: 5 }, () => createPayout([consultationId])),
    );

    const created = attempts.filter((attempt) => attempt.status === 'fulfilled');
    const rejected = attempts.filter((attempt) => attempt.status === 'rejected');

    expect(created).toHaveLength(1);
    expect(rejected).toHaveLength(4);
    expect(await payouts.countDocuments({})).toBe(1);
  });

  it('refuses a batch that overlaps an existing one by a single consultation', async () => {
    const [first, second, third] = await Promise.all([
      givenACompletedConsultation(),
      givenACompletedConsultation(),
      givenACompletedConsultation(),
    ]);

    await createPayout([first, second]);

    // Two of the three are new; one is not. The whole batch is refused rather than
    // silently paying the new ones and quietly skipping the overlap.
    await expect(createPayout([second, third])).rejects.toMatchObject({ code: 11000 });
  });

  it('allows a disjoint batch', async () => {
    const [first, second] = await Promise.all([
      givenACompletedConsultation(),
      givenACompletedConsultation(),
    ]);

    await createPayout([first]);
    await expect(createPayout([second])).resolves.toBeDefined();
    expect(await payouts.countDocuments({})).toBe(2);
  });
});

describe('cancelled payouts', () => {
  it('lets many coexist — the empty-array collision the partial filter prevents', async () => {
    // Without `partialFilterExpression: { 'consultationIds.0': { $exists: true } }`
    // the second of these fails: a unique multikey index treats an empty array as one
    // missing key, so every cancelled payout would collide with every other.
    const ids = await Promise.all([
      givenACompletedConsultation(),
      givenACompletedConsultation(),
      givenACompletedConsultation(),
    ]);

    for (const id of ids) await createPayout([id], 'cancelled');

    expect(await payouts.countDocuments({ status: 'cancelled' })).toBe(3);
  });

  it('releases its consultations so they can be paid in a later batch', async () => {
    const consultationId = await givenACompletedConsultation();

    const cancelled = await createPayout([consultationId], 'cancelled');

    // The record of what it covered survives the release.
    expect(cancelled.voidedConsultationIds.map(String)).toEqual([consultationId.toString()]);

    await expect(createPayout([consultationId])).resolves.toBeDefined();
  });

  it('does not report a released consultation as paid', async () => {
    const consultationId = await givenACompletedConsultation();
    await createPayout([consultationId], 'cancelled');

    // `payoutStateFor` searches `consultationIds` only. A cancelled batch has none, so
    // the consultation reads as unpaid — which is what it is.
    const live = await payouts.find({ consultationIds: consultationId });
    expect(live).toHaveLength(0);
  });
});

describe('what earns', () => {
  it('excludes a consultation whose payment was refunded', async () => {
    const paymentId = new Types.ObjectId();
    const consultationId = await givenACompletedConsultation({ paymentId });

    expect(await earningRows()).toHaveLength(1);

    /*
      A *manual* admin refund: `POST /admin/refunds` takes only a payment id, so
      `consultation.refundId` stays null. Filtering on that field would keep paying the
      practitioner for money the patient had already been given back.
    */
    await refunds.create({
      paymentId,
      consultationId: null,
      orderId: null,
      amount: 50_000,
      reason: 'manual',
      status: 'processed',
      initiatedBy: ADMIN,
    });

    expect(await earningRows()).toHaveLength(0);

    const fresh = await consultations.findById(consultationId);
    expect(fresh?.refundId ?? null).toBeNull();
  });

  it('excludes a consultation whose refund is still pending', async () => {
    // A refund the gateway has not settled is money we have decided to return. Paying
    // and clawing back is worse for everybody than paying in the next batch.
    const paymentId = new Types.ObjectId();
    await givenACompletedConsultation({ paymentId });

    await refunds.create({
      paymentId,
      amount: 50_000,
      reason: 'video_failure',
      status: 'pending',
    });

    expect(await earningRows()).toHaveLength(0);
  });

  it('excludes a free follow-up, which has no settlement at all', async () => {
    await givenACompletedConsultation({ free: true });
    expect(await earningRows()).toHaveLength(0);
  });

  it('excludes anything that did not reach completed', async () => {
    const id = new Types.ObjectId();

    await consultations.create({
      _id: id,
      patientId: PATIENT,
      doctorId: DOCTOR,
      type: 'paid',
      status: 'refunded',
      roomId: `room_cons_${id.toString()}`,
      symptoms: '',
      timestamps: { endedAt: new Date() },
      snapshot: { doctorName: 'Dr Anjali Nair', doctorRegNo: 'KAB-2019-4471', fee: 50_000 },
      settlement: null,
    });

    expect(await earningRows()).toHaveLength(0);
  });

  it('keeps the rate each consultation was settled at', async () => {
    // A commission change must not restate history. These two completed either side of
    // one, and each keeps its own rate.
    await givenACompletedConsultation({ fee: 50_000, commissionBps: 1_500 });
    await givenACompletedConsultation({ fee: 50_000, commissionBps: 2_000 });

    const rows = await earningRows();
    const splits = rows.map((row) => splitFee(row.fee, row.bps));
    const nets = splits.map((split) => split.net).sort((a, b) => a - b);

    expect(nets).toEqual([40_000, 42_500]);
  });

  it('honours the window by endedAt', async () => {
    await givenACompletedConsultation({ endedAt: new Date('2020-01-01T00:00:00Z') });
    await givenACompletedConsultation({ endedAt: new Date() });

    const recent = await consultations.countDocuments({
      doctorId: DOCTOR,
      status: 'completed',
      settlement: { $ne: null },
      'timestamps.endedAt': { $gte: new Date(Date.now() - 86_400_000) },
    });

    expect(recent).toBe(1);
  });
});
