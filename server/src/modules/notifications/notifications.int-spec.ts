import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose, { Connection, Model, Types } from 'mongoose';

import { Notification, NotificationSchema } from './notification.schema';
import { NOTIFICATION_CATALOGUE, renderNotification } from './notification-types';

/**
 * The two guarantees phase 9 names as required tests, against a real database.
 *
 * **Reminder idempotency cannot be tested against a fake model.** The guard is a unique
 * partial index, and whether a second insert collides is a property of MongoDB — an
 * in-memory stand-in would happily accept both and the test would prove nothing about
 * the thing it exists to check.
 *
 * The preference rule is pure logic and is checked here too, beside the data it acts on.
 *
 * Own database, and it **fails rather than skips** when MongoDB is absent.
 */

const SOURCE_URI =
  process.env['MONGODB_URI'] ??
  'mongodb://localhost:27017/dheergayush?replicaSet=rs0&directConnection=true';

function testUri(uri: string): string {
  return uri.replace(/\/([^/?]+)(\?|$)/, '/$1_inttest_notify$2');
}

let connection: Connection;
let notifications: Model<Notification>;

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

  notifications = connection.model(Notification.name, NotificationSchema);

  // The guard under test *is* the index. Without this every assertion below would
  // pass for the wrong reason.
  await notifications.syncIndexes();
}, 30_000);

afterAll(async () => {
  await connection?.dropDatabase().catch(() => undefined);
  await connection?.close().catch(() => undefined);
});

beforeEach(async () => {
  await notifications.deleteMany({});
});

/** What `NotificationsService` writes, minus the service. */
async function send(userId: Types.ObjectId, dedupeKey: string | null): Promise<boolean> {
  try {
    await notifications.create({
      userId,
      type: 'appointment_reminder',
      title: 'Consultation reminder',
      body: 'Your consultation is tomorrow.',
      data: {},
      channels: [{ channel: 'inapp', status: 'queued', sentAt: null }],
      dedupeKey,
    });
    return true;
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return false;
    throw error;
  }
}

describe('the reminder job is idempotent', () => {
  it('run twice, sends once', async () => {
    // The phase's first required test, stated exactly.
    const userId = new Types.ObjectId();
    const key = `reminder:${new Types.ObjectId().toString()}:24h`;

    expect(await send(userId, key)).toBe(true);
    expect(await send(userId, key), 'the second run must not send').toBe(false);

    expect(await notifications.countDocuments({ dedupeKey: key })).toBe(1);
  });

  it('holds when two instances sweep in the same millisecond', async () => {
    /*
      The case an application-level check cannot cover: both processes read "not sent
      yet" before either writes. The unique index is the only thing that decides.
    */
    const userId = new Types.ObjectId();
    const key = `reminder:${new Types.ObjectId().toString()}:1h`;

    const outcomes = await Promise.all([
      send(userId, key),
      send(userId, key),
      send(userId, key),
      send(userId, key),
    ]);

    expect(outcomes.filter(Boolean)).toHaveLength(1);
    expect(await notifications.countDocuments({ dedupeKey: key })).toBe(1);
  });

  it('treats the two windows as different reminders', async () => {
    // 24h and 1h are both due for the same consultation and both should arrive.
    const userId = new Types.ObjectId();
    const consultationId = new Types.ObjectId().toString();

    expect(await send(userId, `reminder:${consultationId}:24h`)).toBe(true);
    expect(await send(userId, `reminder:${consultationId}:1h`)).toBe(true);

    expect(await notifications.countDocuments({ userId })).toBe(2);
  });

  it('does not deduplicate notifications that carry no key', async () => {
    /*
      The trap the phase-5 index bug would reproduce here. `dedupeKey` defaults to
      null, and a plain unique index — or a `sparse` one — would let exactly *one*
      keyless notification exist in the whole collection: the second order
      confirmation, for anybody, would fail at the index.

      The partial filter on `$type: 'string'` is what makes this pass.
    */
    const userId = new Types.ObjectId();

    expect(await send(userId, null)).toBe(true);
    expect(await send(userId, null)).toBe(true);
    expect(await send(new Types.ObjectId(), null)).toBe(true);

    expect(await notifications.countDocuments({ dedupeKey: null })).toBe(3);
  });
});

describe('preferences suppress marketing, never transactional', () => {
  /** The rule from `NotificationsService.send`, restated so the two must agree. */
  function channelsFor(
    type: keyof typeof NOTIFICATION_CATALOGUE,
    stored: Record<string, string[]>,
  ): string[] {
    const definition = NOTIFICATION_CATALOGUE[type];
    const requested = definition.defaultChannels;

    if (definition.transactional) return requested;

    return requested.filter(
      (channel) => channel === 'inapp' || (stored[type] ?? requested).includes(channel),
    );
  }

  it('a disabled preference does not silence a refund', async () => {
    // The phase's third required test. A patient turning everything off must still
    // be told their money is coming back.
    const silenced = { refund_processed: [] as string[] };

    expect(channelsFor('refund_processed', silenced)).toEqual(
      NOTIFICATION_CATALOGUE.refund_processed.defaultChannels,
    );
  });

  /*
    This block replaced `every type in the catalogue is transactional today`, which held
    until phase 11 and predicted its own end: "when the first non-transactional type
    lands, this fails and the suppression path above starts doing real work."

    `medicine_reminder` is that type. A patient must be able to silence their own alarm
    clock — four doses a day is a hundred and twenty pushes a month — and the three tests
    below are the suppression path finally being exercised rather than merely present.
  */

  it('the optional types are exactly the ones a patient may silence', () => {
    // An allow-list rather than a count. Making a type silenceable is a decision about
    // whether somebody can miss it, so a new one should have to be written down here.
    const optional = Object.entries(NOTIFICATION_CATALOGUE)
      .filter(([, definition]) => !definition.transactional)
      .map(([type]) => type);

    expect(optional).toEqual(['medicine_reminder']);
  });

  it('a silenced medicine reminder still reaches the notification centre', () => {
    // `inapp` is never dropped: silencing removes the buzz, not the record. The dose is
    // still in the bell and still on the "due today" screen.
    expect(channelsFor('medicine_reminder', { medicine_reminder: [] })).toEqual(['inapp']);
  });

  it('a silenced medicine reminder sends no push', () => {
    expect(channelsFor('medicine_reminder', { medicine_reminder: [] })).not.toContain('push');

    // And with no preference stored at all, it does — the default is on.
    expect(channelsFor('medicine_reminder', {})).toContain('push');
  });

  it('renders a body with no address, phone or symptom in it', async () => {
    // A notification body reaches a lock screen, an SMS gateway and an email relay.
    const rendered = renderNotification('order_out_for_delivery', {
      orderNumber: 'DG-2026-000123',
      // Deliberately passed, deliberately not rendered.
      address: '14 Mangalath Lane, Kochi',
      phone: '+919000000005',
      symptoms: 'persistent acidity',
    });

    const text = `${rendered.title} ${rendered.body}`;

    expect(text).toContain('DG-2026-000123');
    expect(text).not.toContain('Mangalath');
    expect(text).not.toContain('9000000005');
    expect(text).not.toContain('acidity');
  });
});
