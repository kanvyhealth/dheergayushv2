import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose, { Connection, Model, Types } from 'mongoose';

import { dueReminderFilter } from './dose.sweeper';
import { MedicineReminder, MedicineReminderSchema } from './medicine-reminder.schema';

/**
 * The sweeper's query, run for real.
 *
 * `dueReminderFilter` is exported as a value for exactly this — the same reason
 * `stuckCallFilter` is. A test that paraphrases the query proves the paraphrase works;
 * this runs the thing the sweeper runs, against documents Mongo actually stored.
 *
 * The pause mechanism in particular rests on BSON type bracketing — `{ $lte: date }` does
 * not match `null` — which is a property of the database, not of the code, and so is
 * asserted rather than assumed.
 */

const SOURCE_URI =
  process.env['MONGODB_URI'] ??
  'mongodb://localhost:27017/dheergayush?replicaSet=rs0&directConnection=true';

function testUri(uri: string): string {
  return uri.replace(/\/([^/?]+)(\?|$)/, '/$1_inttest_sweep$2');
}

const NOW = new Date('2026-08-10T03:30:00Z'); // 09:00 IST

let connection: Connection;
let reminders: Model<MedicineReminder>;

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

  reminders = connection.model(MedicineReminder.name, MedicineReminderSchema);
  await reminders.syncIndexes();
}, 30_000);

afterAll(async () => {
  await connection?.dropDatabase().catch(() => undefined);
  await connection?.close().catch(() => undefined);
});

beforeEach(async () => {
  await reminders.deleteMany({});
});

async function seed(overrides: Record<string, unknown>): Promise<Types.ObjectId> {
  const doc = await reminders.create({
    patientId: new Types.ObjectId(),
    prescriptionId: null,
    medicineIndex: null,
    source: 'standalone',
    snapshot: { medicineName: 'Triphala Churna' },
    times: ['09:00'],
    timezone: 'Asia/Kolkata',
    startsOn: '2026-08-01',
    status: 'active',
    nextDueAt: NOW,
    nextDueLocalDate: '2026-08-10',
    nextDueTime: '09:00',
    ...overrides,
  });
  return doc._id;
}

describe('what the sweeper picks up', () => {
  it('takes an active reminder whose dose is due', async () => {
    const id = await seed({});
    const found = await reminders.find(dueReminderFilter(NOW));

    expect(found.map((doc) => doc._id.toString())).toEqual([id.toString()]);
  });

  it('takes one that is slightly ahead, inside the lookahead', async () => {
    // Twenty seconds out, and the lookahead is thirty — a dose at 09:00:20 goes out on
    // the 09:00:00 tick rather than a minute late.
    await seed({ nextDueAt: new Date(NOW.getTime() + 20_000) });

    expect(await reminders.countDocuments(dueReminderFilter(NOW))).toBe(1);
  });

  it('leaves one that is properly in the future', async () => {
    await seed({ nextDueAt: new Date(NOW.getTime() + 10 * 60_000) });

    expect(await reminders.countDocuments(dueReminderFilter(NOW))).toBe(0);
  });

  it('leaves a paused reminder alone even when its slot has passed', async () => {
    /*
      Both guards, tested together.

      Pausing sets `status: 'paused'` *and* nulls `nextDueAt`. Either alone would exclude
      it; keeping both means a future edit that forgets one does not silently start
      pinging somebody who asked for quiet.
    */
    await seed({ status: 'paused', nextDueAt: null, nextDueLocalDate: null, nextDueTime: null });

    expect(await reminders.countDocuments(dueReminderFilter(NOW))).toBe(0);
  });

  it('does not match a null nextDueAt through the range operator', async () => {
    // The BSON type-bracketing property the pause mechanism rests on, asserted directly:
    // `{ $lte: <date> }` does not match null. If this ever changed, pause would break in
    // a way that only showed up as a patient being pinged at 3am.
    await seed({ status: 'active', nextDueAt: null, nextDueLocalDate: null, nextDueTime: null });

    expect(await reminders.countDocuments(dueReminderFilter(NOW))).toBe(0);
  });

  it('leaves a completed or cancelled reminder alone', async () => {
    await seed({ status: 'completed', nextDueAt: null });
    await seed({ status: 'cancelled', nextDueAt: null });
    // Even one left with a stale cursor by a bug elsewhere stays out on status alone.
    await seed({ status: 'cancelled' });

    expect(await reminders.countDocuments(dueReminderFilter(NOW))).toBe(0);
  });

  it('orders the backlog oldest first', async () => {
    const older = await seed({ nextDueAt: new Date(NOW.getTime() - 60 * 60_000) });
    const newer = await seed({ nextDueAt: NOW });

    const found = await reminders.find(dueReminderFilter(NOW)).sort({ nextDueAt: 1 });

    // A backlog drains in the order it accumulated, so the oldest dose is not the one
    // dropped when a batch limit bites.
    expect(found.map((doc) => doc._id.toString())).toEqual([older.toString(), newer.toString()]);
  });
});
