import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose, { Connection, Model, Types } from 'mongoose';
import { SHARED_CONSTANTS } from '@dheergayush/contracts';

import { Consultation, ConsultationSchema } from './consultation.schema';
import { stuckCallFilter } from './consultation.state-machine';

/**
 * The grace window, against a real database.
 *
 * Phase 6 task 10 is one sentence — "a 20s network drop must not end the consultation"
 * — and the whole of it lives in a MongoDB query whose interesting behaviour no fake
 * model reproduces:
 *
 *   - `$nor` over a field that is **missing** on a participant who has never sent a
 *     heartbeat. A missing field is not `null` and neither is greater than a date.
 *   - `$gt` against an explicit `null`, which is what the schema defaults to.
 *
 * Get either wrong and the sweeper ends every live call or none of them, silently and
 * only in production, and the refunds it issues are indistinguishable from real video
 * failures. The wall-clock version of this check would take a hundred seconds per case,
 * which is why `sweepStuckCalls` takes its clock as an argument.
 *
 * Same harness as `money-path.int-spec.ts`: its own database, and it **fails rather
 * than skips** when MongoDB is absent.
 */

const SOURCE_URI =
  process.env['MONGODB_URI'] ??
  'mongodb://localhost:27017/dheergayush?replicaSet=rs0&directConnection=true';

/**
 * `dheergayush` → `dheergayush_inttest_calls`.
 *
 * A **different** database from `money-path.int-spec.ts`, and it has to be. Vitest runs
 * test files in parallel, both suites drop their database in `afterAll`, and sharing a
 * name means one of them deletes the collections the other is mid-way through using.
 * The symptom is `MongoServerError: collection dropped` in whichever file lost, which
 * reads as a bug in the code under test rather than in the harness.
 */
function testUri(uri: string): string {
  return uri.replace(/\/([^/?]+)(\?|$)/, '/$1_inttest_calls$2');
}

let connection: Connection;
let consultations: Model<Consultation>;

const GRACE_MS = SHARED_CONSTANTS.CALL_GRACE_MS;
const NOW = new Date('2026-08-06T10:00:00.000Z');
const CUTOFF = new Date(NOW.getTime() - GRACE_MS);

/** Relative to NOW, so every case reads as "n seconds ago". */
function secondsAgo(seconds: number): Date {
  return new Date(NOW.getTime() - seconds * 1_000);
}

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
  await consultations.syncIndexes();
}, 30_000);

afterAll(async () => {
  await connection?.dropDatabase().catch(() => undefined);
  await connection?.close().catch(() => undefined);
});

beforeEach(async () => {
  await consultations.deleteMany({});
});

interface CallShape {
  joinedSecondsAgo: number;
  patientLastSeenSecondsAgo?: number | null;
  doctorLastSeenSecondsAgo?: number | null;
  status?: string;
}

async function givenACall(shape: CallShape): Promise<Types.ObjectId> {
  const id = new Types.ObjectId();

  await consultations.create({
    _id: id,
    patientId: new Types.ObjectId(),
    doctorId: new Types.ObjectId(),
    type: 'paid',
    status: shape.status ?? 'in_call',
    roomId: `room_cons_${id.toString()}`,
    timestamps: { joinedAt: secondsAgo(shape.joinedSecondsAgo) },
    participants: {
      patientJoinedAt: secondsAgo(shape.joinedSecondsAgo),
      doctorJoinedAt: secondsAgo(shape.joinedSecondsAgo),
      patientLastSeenAt:
        shape.patientLastSeenSecondsAgo == null
          ? null
          : secondsAgo(shape.patientLastSeenSecondsAgo),
      doctorLastSeenAt:
        shape.doctorLastSeenSecondsAgo == null
          ? null
          : secondsAgo(shape.doctorLastSeenSecondsAgo),
    },
    snapshot: { doctorName: 'Dr Anjali Nair', doctorRegNo: 'KAB-2019-4471', fee: 79_900 },
  });

  return id;
}

async function swept(): Promise<string[]> {
  const rows = await consultations.find(stuckCallFilter(CUTOFF), { _id: 1 });
  return rows.map((row) => row._id.toString());
}

describe('the call grace window', () => {
  it('leaves a call alone through a twenty-second drop on both sides', async () => {
    // The exact scenario the spec names. Both participants stopped beating twenty
    // seconds ago — a tunnel, a lift, a handover between cell towers.
    const id = await givenACall({
      joinedSecondsAgo: 600,
      patientLastSeenSecondsAgo: 20,
      doctorLastSeenSecondsAgo: 20,
    });

    expect(await swept()).not.toContain(id.toString());
  });

  it('ends a call both sides have been silent in for longer than the grace window', async () => {
    const id = await givenACall({
      joinedSecondsAgo: 600,
      patientLastSeenSecondsAgo: GRACE_MS / 1_000 + 5,
      doctorLastSeenSecondsAgo: GRACE_MS / 1_000 + 5,
    });

    expect(await swept()).toContain(id.toString());
  });

  it('keeps a call in which one side is still beating', async () => {
    // The patient's phone died; the doctor is on screen waiting for them to come back.
    // Ending this would refund a consultation the doctor is still holding a slot for.
    const id = await givenACall({
      joinedSecondsAgo: 600,
      patientLastSeenSecondsAgo: 600,
      doctorLastSeenSecondsAgo: 3,
    });

    expect(await swept()).not.toContain(id.toString());
  });

  it('treats a participant who never beat as silent, not as absent from the query', async () => {
    // `null`, which is the schema default, must compare as "older than the cutoff".
    // If `$gt: cutoff` matched null, this call would never be swept and would sit in
    // `in_call` forever with the money taken.
    const id = await givenACall({
      joinedSecondsAgo: 600,
      patientLastSeenSecondsAgo: null,
      doctorLastSeenSecondsAgo: null,
    });

    expect(await swept()).toContain(id.toString());
  });

  it('handles the heartbeat fields being absent rather than null', async () => {
    // A consultation written before phase 6 has no such fields at all. A missing field
    // is not the same as a null one in MongoDB, and the wrong operator here would leave
    // every pre-existing call permanently unsweepable.
    const id = new Types.ObjectId();

    await consultations.collection.insertOne({
      _id: id,
      patientId: new Types.ObjectId(),
      doctorId: new Types.ObjectId(),
      type: 'paid',
      status: 'in_call',
      roomId: `room_cons_${id.toString()}`,
      timestamps: { joinedAt: secondsAgo(600) },
      participants: { patientJoinedAt: secondsAgo(600), doctorJoinedAt: secondsAgo(600) },
      snapshot: { doctorName: 'Dr Anjali Nair', doctorRegNo: 'KAB-2019-4471', fee: 79_900 },
      createdAt: secondsAgo(900),
      updatedAt: secondsAgo(900),
    } as never);

    expect(await swept()).toContain(id.toString());
  });

  it('ignores a call that only just started', async () => {
    // Joined ten seconds ago and not yet beaten. Without the `joinedAt` bound this
    // would be swept immediately — every call would die the moment it connected.
    const id = await givenACall({
      joinedSecondsAgo: 10,
      patientLastSeenSecondsAgo: null,
      doctorLastSeenSecondsAgo: null,
    });

    expect(await swept()).not.toContain(id.toString());
  });

  it.each(['accepted', 'completed', 'ringing', 'failed'])(
    'never touches a consultation in %s',
    async (status) => {
      const id = await givenACall({
        joinedSecondsAgo: 600,
        patientLastSeenSecondsAgo: null,
        doctorLastSeenSecondsAgo: null,
        status,
      });

      expect(await swept()).not.toContain(id.toString());
    },
  );

  it('picks out only the stuck call from a mixed set', async () => {
    const live = await givenACall({
      joinedSecondsAgo: 600,
      patientLastSeenSecondsAgo: 2,
      doctorLastSeenSecondsAgo: 2,
    });
    const dropped = await givenACall({
      joinedSecondsAgo: 600,
      patientLastSeenSecondsAgo: 20,
      doctorLastSeenSecondsAgo: 20,
    });
    const stuck = await givenACall({
      joinedSecondsAgo: 600,
      patientLastSeenSecondsAgo: 300,
      doctorLastSeenSecondsAgo: 300,
    });

    expect(await swept()).toEqual([stuck.toString()]);
    expect(await swept()).not.toContain(live.toString());
    expect(await swept()).not.toContain(dropped.toString());
  });
});
