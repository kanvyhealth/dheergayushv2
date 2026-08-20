import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose, { Connection, Model, Types } from 'mongoose';

import {
  DoctorProfileChange,
  DoctorProfileChangeSchema,
} from './doctor-profile-change.schema';

/**
 * The profile-change record, against a real database.
 *
 * Both properties here are properties of **Mongoose**, not of our service code, so a
 * unit test against a plain object would prove nothing:
 *
 * 1. **An unrequested array must stay absent.** Mongoose materialises `[]` for any
 *    array path the caller omitted unless the prop says `default: undefined`. Approval
 *    applies every field that is not `undefined`, so a manufactured `[]` means a
 *    request to change *only the fee* silently wipes the practitioner's qualifications
 *    — which are printed on every prescription they issue. This is not hypothetical:
 *    it erased `['BAMS', 'MD (Ayu)']` from a seeded profile during development.
 *
 * 2. **One open request per practitioner**, enforced by a unique partial index rather
 *    than a read-then-write check that two concurrent submissions can both pass.
 */

const SOURCE_URI =
  process.env['MONGODB_URI'] ??
  'mongodb://localhost:27017/dheergayush?replicaSet=rs0&directConnection=true';

function testUri(uri: string): string {
  return uri.replace(/\/([^/?]+)(\?|$)/, '/$1_inttest_profilechanges$2');
}

let connection: Connection;
let changes: Model<DoctorProfileChange>;

const DOCTOR = new Types.ObjectId();
const OTHER_DOCTOR = new Types.ObjectId();
const USER = new Types.ObjectId();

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

  changes = connection.model(DoctorProfileChange.name, DoctorProfileChangeSchema);
  await changes.syncIndexes();
}, 30_000);

afterAll(async () => {
  await connection?.dropDatabase().catch(() => undefined);
  await connection?.close().catch(() => undefined);
});

beforeEach(async () => {
  await changes.deleteMany({});
});

function submission(
  doctorId: Types.ObjectId,
  requested: Record<string, unknown>,
): Record<string, unknown> {
  return {
    doctorId,
    submittedByUserId: USER,
    status: 'pending',
    requested,
    current: { consultationFee: 49_900 },
  };
}

describe('an unrequested field stays absent', () => {
  it('does not manufacture an empty qualifications array', async () => {
    // The regression. A fee-only request must not carry `qualifications: []`, because
    // approval applies everything that is not undefined.
    const created = await changes.create(submission(DOCTOR, { consultationFee: 60_000 }));

    const stored = await changes.findById(created._id).lean();

    expect(stored?.requested.consultationFee).toBe(60_000);
    expect(stored?.requested.qualifications).toBeUndefined();
    expect(stored?.requested.specialisations).toBeUndefined();
    expect(stored?.requested.documents).toBeUndefined();
  });

  it('keeps an empty array that was genuinely requested', async () => {
    // The other half. Clearing a list is a real thing a practitioner may ask for, and
    // the fix for the bug above must not make it unexpressible.
    const created = await changes.create(
      submission(DOCTOR, { specialisations: [], consultationFee: 60_000 }),
    );

    const stored = await changes.findById(created._id).lean();

    expect(stored?.requested.specialisations).toEqual([]);
    expect(stored?.requested.qualifications).toBeUndefined();
  });

  it('round-trips a full request unchanged', async () => {
    const created = await changes.create(
      submission(DOCTOR, {
        name: 'Dr Anjali Nair',
        specialisations: ['panchakarma'],
        qualifications: ['BAMS', 'MD (Ayu)'],
        consultationFee: 60_000,
      }),
    );

    const stored = await changes.findById(created._id).lean();

    expect(stored?.requested.qualifications).toEqual(['BAMS', 'MD (Ayu)']);
    expect(stored?.requested.name).toBe('Dr Anjali Nair');
  });
});

describe('one open request per practitioner', () => {
  it('refuses a second pending request', async () => {
    await changes.create(submission(DOCTOR, { consultationFee: 60_000 }));

    await expect(
      changes.create(submission(DOCTOR, { consultationFee: 70_000 })),
    ).rejects.toMatchObject({ code: 11000 });
  });

  it('holds when several submissions race', async () => {
    const attempts = await Promise.allSettled(
      Array.from({ length: 5 }, (_, index) =>
        changes.create(submission(DOCTOR, { consultationFee: 60_000 + index })),
      ),
    );

    expect(attempts.filter((attempt) => attempt.status === 'fulfilled')).toHaveLength(1);
    expect(await changes.countDocuments({ status: 'pending' })).toBe(1);
  });

  it('does not constrain a different practitioner', async () => {
    await changes.create(submission(DOCTOR, { consultationFee: 60_000 }));

    await expect(
      changes.create(submission(OTHER_DOCTOR, { consultationFee: 60_000 })),
    ).resolves.toBeDefined();
  });

  it('lets a practitioner resubmit after a rejection', async () => {
    // The index is partial on `status: 'pending'`, so a rejected row does not block the
    // next attempt — which is what makes "fix it and try again" possible.
    const first = await changes.create(submission(DOCTOR, { consultationFee: 60_000 }));
    await changes.updateOne({ _id: first._id }, { $set: { status: 'rejected' } });

    await expect(
      changes.create(submission(DOCTOR, { consultationFee: 65_000 })),
    ).resolves.toBeDefined();
  });

  it('lets many decided requests coexist', async () => {
    for (const status of ['approved', 'rejected', 'approved']) {
      const created = await changes.create(submission(DOCTOR, { consultationFee: 60_000 }));
      await changes.updateOne({ _id: created._id }, { $set: { status } });
    }

    expect(await changes.countDocuments({ doctorId: DOCTOR })).toBe(3);
  });
});
