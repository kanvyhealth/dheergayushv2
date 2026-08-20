import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose, { Connection, Model, Types } from 'mongoose';

import { DoseLog, DoseLogSchema } from './dose-log.schema';
import { MedicineReminder, MedicineReminderSchema } from './medicine-reminder.schema';

/**
 * The sweeper's idempotency, against a real database.
 *
 * **This cannot be tested against a fake model.** The guarantee is a unique partial
 * index, and whether a second insert collides is a property of MongoDB — an in-memory
 * stand-in would accept both writes and the test would prove nothing about the thing it
 * exists to check. It is also the case an application-level "have I created this?" cannot
 * cover: two processes can both answer "no" in the same millisecond.
 *
 * Own database, and it **fails rather than skips** when MongoDB is absent.
 */

const SOURCE_URI =
  process.env['MONGODB_URI'] ??
  'mongodb://localhost:27017/dheergayush?replicaSet=rs0&directConnection=true';

function testUri(uri: string): string {
  return uri.replace(/\/([^/?]+)(\?|$)/, '/$1_inttest_dose$2');
}

let connection: Connection;
let doses: Model<DoseLog>;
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

  doses = connection.model(DoseLog.name, DoseLogSchema);
  reminders = connection.model(MedicineReminder.name, MedicineReminderSchema);

  // The guard under test *is* the index. Without this every assertion below would pass
  // for the wrong reason.
  await Promise.all([doses.syncIndexes(), reminders.syncIndexes()]);
}, 30_000);

afterAll(async () => {
  await connection?.dropDatabase().catch(() => undefined);
  await connection?.close().catch(() => undefined);
});

beforeEach(async () => {
  await Promise.all([doses.deleteMany({}), reminders.deleteMany({})]);
});

/** What `DoseSweeper` writes, minus the sweeper. */
async function fire(
  reminderId: Types.ObjectId,
  patientId: Types.ObjectId,
  localDate: string,
  localTime: string,
): Promise<boolean> {
  try {
    await doses.create({
      reminderId,
      patientId,
      dueAt: new Date(`${localDate}T00:00:00Z`),
      localDate,
      localTime,
      timezone: 'Asia/Kolkata',
      status: 'pending',
      dedupeKey: `dose:${reminderId.toString()}:${localDate}:${localTime}`,
      medicineName: 'Triphala Churna',
    });
    return true;
  } catch (error: unknown) {
    if ((error as { code?: number }).code === 11000) return false;
    throw error;
  }
}

describe('one dose per slot, guaranteed by an index', () => {
  it('refuses the same slot twice', async () => {
    const reminderId = new Types.ObjectId();
    const patientId = new Types.ObjectId();

    expect(await fire(reminderId, patientId, '2026-08-10', '09:00')).toBe(true);
    expect(await fire(reminderId, patientId, '2026-08-10', '09:00')).toBe(false);
    expect(await doses.countDocuments({})).toBe(1);
  });

  it('holds when four instances sweep in the same millisecond', async () => {
    /*
      The case the whole design rests on, and the one an `if` cannot cover.

      Two API instances ticking at the same moment, or a retried tick during a deploy,
      both read "no dose yet" and both write. Here they collide at the database instead,
      and a patient is pinged once rather than four times — which matters because being
      pinged four times for one dose is how somebody turns notifications off for good.
    */
    const reminderId = new Types.ObjectId();
    const patientId = new Types.ObjectId();

    const outcomes = await Promise.all([
      fire(reminderId, patientId, '2026-08-10', '09:00'),
      fire(reminderId, patientId, '2026-08-10', '09:00'),
      fire(reminderId, patientId, '2026-08-10', '09:00'),
      fire(reminderId, patientId, '2026-08-10', '09:00'),
    ]);

    expect(outcomes.filter(Boolean)).toHaveLength(1);
    expect(await doses.countDocuments({})).toBe(1);
  });

  it('treats two slots on one day as two doses', async () => {
    const reminderId = new Types.ObjectId();
    const patientId = new Types.ObjectId();

    expect(await fire(reminderId, patientId, '2026-08-10', '09:00')).toBe(true);
    expect(await fire(reminderId, patientId, '2026-08-10', '21:00')).toBe(true);
    expect(await doses.countDocuments({})).toBe(2);
  });

  it('treats the same slot on two days as two doses', async () => {
    const reminderId = new Types.ObjectId();
    const patientId = new Types.ObjectId();

    expect(await fire(reminderId, patientId, '2026-08-10', '09:00')).toBe(true);
    expect(await fire(reminderId, patientId, '2026-08-11', '09:00')).toBe(true);
    expect(await doses.countDocuments({})).toBe(2);
  });

  it('does not let a dose exist without a dedupe key', async () => {
    /*
      Asserted from the other side of the phase-5 partial-index trap.

      The index is partial on `$type: 'string'`, so a null key would not collide — the
      only thing stopping a keyless dose is `required` on the field. If somebody drops
      that later, the index quietly stops guarding anything, and this is what says so.
    */
    await expect(
      doses.create({
        reminderId: new Types.ObjectId(),
        patientId: new Types.ObjectId(),
        dueAt: new Date(),
        localDate: '2026-08-10',
        localTime: '09:00',
        timezone: 'Asia/Kolkata',
        status: 'pending',
        medicineName: 'Triphala Churna',
      }),
    ).rejects.toThrow(/dedupeKey/);
  });
});

describe('one reminder per prescribed medicine', () => {
  it('refuses a second reminder for the same medicine on the same prescription', async () => {
    const patientId = new Types.ObjectId();
    const prescriptionId = new Types.ObjectId();

    const base = {
      patientId,
      prescriptionId,
      source: 'prescription' as const,
      snapshot: { medicineName: 'Triphala Churna' },
      times: ['09:00'],
      timezone: 'Asia/Kolkata',
      startsOn: '2026-08-10',
      status: 'active' as const,
    };

    await reminders.create({ ...base, medicineIndex: 0 });
    await expect(reminders.create({ ...base, medicineIndex: 0 })).rejects.toMatchObject({
      code: 11000,
    });

    // A different medicine on the same prescription is a different reminder.
    await expect(reminders.create({ ...base, medicineIndex: 1 })).resolves.toBeDefined();
  });

  it('lets a patient hold many standalone reminders', async () => {
    /*
      The phase-5 trap, restated for this index.

      `prescriptionId` defaults to null, so a `sparse` unique index here would permit
      exactly *one* standalone reminder per patient in the entire collection and reject
      the second with a duplicate-key error nobody could explain. `partialFilterExpression`
      on `$type: 'objectId'` is what makes this pass.
    */
    const patientId = new Types.ObjectId();

    const standalone = {
      patientId,
      prescriptionId: null,
      medicineIndex: null,
      source: 'standalone' as const,
      times: ['09:00'],
      timezone: 'Asia/Kolkata',
      startsOn: '2026-08-10',
      status: 'active' as const,
    };

    await reminders.create({ ...standalone, snapshot: { medicineName: 'Ashwagandha' } });
    await reminders.create({ ...standalone, snapshot: { medicineName: 'Brahmi' } });
    await reminders.create({ ...standalone, snapshot: { medicineName: 'Guduchi' } });

    expect(await reminders.countDocuments({ patientId })).toBe(3);
  });
});
