import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose, { Connection, Model, Types } from 'mongoose';

import { User, UserSchema } from '../users/user.schema';
import { DoseLog, DoseLogSchema } from '../medication/dose-log.schema';
import { MedicineReminder, MedicineReminderSchema } from '../medication/medicine-reminder.schema';
import { DeletionRequest, DeletionRequestSchema } from './deletion-request.schema';

/**
 * Erasure, against a real database.
 *
 * Three of the four things that can go wrong here are properties of MongoDB rather than
 * of the code, so a fake model would prove nothing:
 *
 * 1. **One open request per user** is a unique partial index, not an application check.
 *    Two taps on a slow connection are two concurrent inserts, and a `findOne` followed
 *    by a `create` loses that race — the same shape as the refund double-guard from
 *    phase 5 (CLAUDE.md's third testing priority).
 * 2. A rejected request must not block a later one. That is what makes the index partial
 *    rather than plain, and the distinction only exists in the database.
 * 3. Erasing twice must not collide on `firebaseUid` or `phone`, both of which are
 *    `unique` and `required`. This is why the tombstone carries the user's own id.
 *
 * Own database, and it fails rather than skips when MongoDB is absent.
 */

const SOURCE_URI =
  process.env['MONGODB_URI'] ??
  'mongodb://localhost:27017/dheergayush?replicaSet=rs0&directConnection=true';

function testUri(uri: string): string {
  return uri.replace(/\/([^/?]+)(\?|$)/, '/$1_inttest_erasure$2');
}

let connection: Connection;
let users: Model<User>;
let requests: Model<DeletionRequest>;
let reminders: Model<MedicineReminder>;
let doses: Model<DoseLog>;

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

  users = connection.model(User.name, UserSchema);
  requests = connection.model(DeletionRequest.name, DeletionRequestSchema);
  reminders = connection.model(MedicineReminder.name, MedicineReminderSchema);
  doses = connection.model(DoseLog.name, DoseLogSchema);

  await Promise.all([
    users.syncIndexes(),
    requests.syncIndexes(),
    reminders.syncIndexes(),
    doses.syncIndexes(),
  ]);
}, 30_000);

afterAll(async () => {
  await connection?.dropDatabase().catch(() => undefined);
  await connection?.close().catch(() => undefined);
});

beforeEach(async () => {
  await Promise.all([
    users.deleteMany({}),
    requests.deleteMany({}),
    reminders.deleteMany({}),
    doses.deleteMany({}),
  ]);
});

async function makePatient(suffix: string): Promise<Types.ObjectId> {
  const user = await users.create({
    firebaseUid: `uid-${suffix}`,
    phone: `+9190000000${suffix}`,
    name: 'Lakshmi Menon',
    email: `patient-${suffix}@example.com`,
    dateOfBirth: new Date('1988-04-02'),
    role: 'patient',
    consentedAt: new Date(),
    consentPolicyVersion: '2026-01',
    addresses: [
      {
        label: 'Home',
        line1: '14 Mangalath Lane',
        city: 'Kochi',
        state: 'Kerala',
        pincode: '682036',
        isDefault: true,
      },
    ],
  });

  return user._id;
}

/** The erasure `DpdpService.erase` performs, restated so the index rules are visible. */
async function erase(userId: Types.ObjectId): Promise<void> {
  const user = await users.findById(userId);
  if (!user) throw new Error('missing');

  const tombstone = `erased:${user._id.toString()}`;

  user.firebaseUid = tombstone;
  user.phone = tombstone;
  user.name = 'Erased account';
  user.email = null;
  user.gender = null;
  user.dateOfBirth = null;
  user.addresses.splice(0, user.addresses.length);
  user.notificationPreferences = {};
  user.status = 'suspended';
  user._deleted = true;

  await user.save();

  // What `MedicationService.eraseFor` does, inside the same transaction in production.
  await doses.deleteMany({ patientId: userId });
  await reminders.deleteMany({ patientId: userId });
}

/** A reminder and one dose against it, so the erasure has something to remove. */
async function giveMedication(patientId: Types.ObjectId): Promise<void> {
  const reminder = await reminders.create({
    patientId,
    prescriptionId: null,
    medicineIndex: null,
    source: 'standalone',
    snapshot: { medicineName: 'Triphala Churna' },
    times: ['09:00'],
    timezone: 'Asia/Kolkata',
    startsOn: '2026-08-01',
    status: 'active',
  });

  await doses.create({
    reminderId: reminder._id,
    patientId,
    dueAt: new Date('2026-08-10T03:30:00Z'),
    localDate: '2026-08-10',
    localTime: '09:00',
    timezone: 'Asia/Kolkata',
    status: 'taken',
    dedupeKey: `dose:${reminder._id.toString()}:2026-08-10:09:00`,
    medicineName: 'Triphala Churna',
  });
}

describe('one open erasure request per user', () => {
  it('refuses a second pending request', async () => {
    const userId = await makePatient('1');

    await requests.create({ userId, status: 'pending', requestedAt: new Date() });

    await expect(
      requests.create({ userId, status: 'pending', requestedAt: new Date() }),
    ).rejects.toMatchObject({ code: 11000 });
  });

  it('lets exactly one of two concurrent requests win', async () => {
    // Two taps on a slow connection. An application-level `findOne` then `create`
    // loses this race; the index does not.
    const userId = await makePatient('2');

    const results = await Promise.allSettled([
      requests.create({ userId, status: 'pending', requestedAt: new Date() }),
      requests.create({ userId, status: 'pending', requestedAt: new Date() }),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await requests.countDocuments({ userId, status: 'pending' })).toBe(1);
  });

  it('allows a new request after the first was rejected', async () => {
    // The reason the index is partial. A plain unique index on userId would refuse
    // this forever — one refusal and the patient could never ask again.
    const userId = await makePatient('3');

    const first = await requests.create({ userId, status: 'pending', requestedAt: new Date() });
    first.status = 'rejected';
    first.rejectionReason = 'An order was still in flight.';
    await first.save();

    await expect(
      requests.create({ userId, status: 'pending', requestedAt: new Date() }),
    ).resolves.toBeTruthy();
  });

  it('allows a new request after the first was completed', async () => {
    const userId = await makePatient('4');

    const first = await requests.create({ userId, status: 'pending', requestedAt: new Date() });
    first.status = 'completed';
    await first.save();

    await expect(
      requests.create({ userId, status: 'pending', requestedAt: new Date() }),
    ).resolves.toBeTruthy();
  });
});

describe('the erasure itself', () => {
  it('removes identity and contact details but keeps the row', async () => {
    const userId = await makePatient('5');

    await erase(userId);

    const after = await users.findById(userId);

    // The row survives because consultations and orders point at it. What is gone is
    // the person: nothing here identifies or contacts anybody.
    expect(after).not.toBeNull();
    expect(after?.name).toBe('Erased account');
    expect(after?.email).toBeNull();
    expect(after?.dateOfBirth).toBeNull();
    expect(after?.gender).toBeNull();
    expect(after?.addresses).toHaveLength(0);
    expect(after?._deleted).toBe(true);
    expect(after?.status).toBe('suspended');
    expect(after?.phone).not.toContain('9000000005');
  });

  it('keeps the consent record', async () => {
    // Deliberate, and the one thing about this that looks wrong at a glance. Consent is
    // the evidence we were entitled to hold what we just erased; DPDP requires it to be
    // demonstrable, so destroying it would leave us unable to show compliance with the
    // Act that prompted the erasure. See docs/data-retention.md.
    const userId = await makePatient('6');

    await erase(userId);

    const after = await users.findById(userId);
    expect(after?.consentedAt).toBeInstanceOf(Date);
    expect(after?.consentPolicyVersion).toBe('2026-01');
  });

  it('deletes medicine reminders and dose history outright', async () => {
    /*
      The asymmetry with prescriptions, asserted.

      A consultation record is a *practitioner's* record about a patient and is kept for
      three years under the Telemedicine Practice Guidelines, detached from identity. A
      medicine reminder is the patient's own record about themselves — nothing requires us
      to keep it, so "erase" means erase, not anonymise. `docs/data-retention.md` states
      the same thing in the language a regulator reads.
    */
    const userId = await makePatient('9');
    await giveMedication(userId);

    expect(await reminders.countDocuments({ patientId: userId })).toBe(1);
    expect(await doses.countDocuments({ patientId: userId })).toBe(1);

    await erase(userId);

    expect(await reminders.countDocuments({ patientId: userId })).toBe(0);
    expect(await doses.countDocuments({ patientId: userId })).toBe(0);
  });

  it('leaves another patient’s reminders untouched', async () => {
    const erased = await makePatient('4');
    const untouched = await makePatient('5');
    await giveMedication(erased);
    await giveMedication(untouched);

    await erase(erased);

    expect(await reminders.countDocuments({ patientId: untouched })).toBe(1);
    expect(await doses.countDocuments({ patientId: untouched })).toBe(1);
  });

  it('erases two accounts without colliding on the unique fields', async () => {
    // `firebaseUid` and `phone` are both required and unique. Clearing them to a shared
    // sentinel — '' or 'erased' — makes the second erasure fail on a duplicate key, and
    // it fails at the point where the first account is already gone.
    const first = await makePatient('7');
    const second = await makePatient('8');

    await erase(first);
    await expect(erase(second)).resolves.toBeUndefined();

    const rows = await users.find({ _deleted: true });
    expect(rows).toHaveLength(2);
    expect(new Set(rows.map((r) => r.phone)).size).toBe(2);
  });

  it('leaves the account unable to sign in', async () => {
    // The Firebase uid is how a sign-in finds the account. After erasure the real uid
    // matches nothing, so the same phone signing in again gets a fresh account rather
    // than the erased one.
    const userId = await makePatient('9');

    await erase(userId);

    expect(await users.findOne({ firebaseUid: 'uid-9' })).toBeNull();
    expect(await users.findOne({ phone: '+919000000009' })).toBeNull();
  });
});
