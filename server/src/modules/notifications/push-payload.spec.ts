import { describe, expect, it } from 'vitest';

import { PUSH_TYPE, ringMessage } from './push-payload';

/**
 * Task 4, as assertions.
 *
 * Every check here is about a property that is invisible in development and decides
 * whether a doctor's phone rings: a `notification` key silently downgrades the message
 * to a banner, a missing priority lets Doze batch it, a missing TTL delivers it hours
 * later, and symptoms in the payload put health data on a lock screen.
 */

const EXPIRES_AT = new Date(Date.now() + 45_000);

const PAYLOAD = {
  consultationId: '6a7415b1702acc511d7a8dc8',
  patientName: 'Meera Pillai',
  fee: 79_900,
  expiresAt: EXPIRES_AT,
};

describe('ringMessage', () => {
  it('is a data message and carries no notification key', () => {
    const message = ringMessage(['tok-1'], PAYLOAD);

    // The single most important line in this file. With a `notification` key FCM
    // renders a banner and the app is not woken to present a call — the v1 failure.
    expect(message).not.toHaveProperty('notification');
    expect(message.android).not.toHaveProperty('notification');
    expect(message.apns?.payload?.['aps']).not.toHaveProperty('alert');

    expect(message.data?.['type']).toBe(PUSH_TYPE.CONSULTATION_RING);
  });

  it('asks Android for high priority and expires with the ring', () => {
    const message = ringMessage(['tok-1'], PAYLOAD);

    expect(message.android?.priority).toBe('high');
    expect(message.android?.directBootOk).toBe(true);

    // A ring is worthless once the consultation has timed out. Left to default, FCM
    // stores it for four weeks and delivers it when the handset next wakes.
    expect(message.android?.ttl).toBeGreaterThan(0);
    expect(message.android?.ttl).toBeLessThanOrEqual(45_000);
  });

  it('asks APNs for immediate background delivery', () => {
    const message = ringMessage(['tok-1'], PAYLOAD);

    expect(message.apns?.headers?.['apns-priority']).toBe('10');
    expect(message.apns?.headers?.['apns-push-type']).toBe('background');
    expect(message.apns?.payload?.['aps']).toMatchObject({ contentAvailable: true });

    const expiration = Number(message.apns?.headers?.['apns-expiration']);
    expect(expiration).toBe(Math.floor(EXPIRES_AT.getTime() / 1000));
  });

  it('carries every value as a string, because FCM data carries nothing else', () => {
    const message = ringMessage(['tok-1'], PAYLOAD);

    for (const value of Object.values(message.data ?? {})) {
      expect(typeof value).toBe('string');
    }

    // Paise, stringified — not rupees, and not a float (rule 5).
    expect(message.data?.['fee']).toBe('79900');
  });

  it('never puts symptoms on a lock screen', () => {
    const message = ringMessage(['tok-1'], PAYLOAD);
    const serialised = JSON.stringify(message);

    expect(message.data).not.toHaveProperty('symptoms');
    expect(serialised).not.toContain('acidity');
    // The whole ring, including what the doctor is told, is a name and a fee.
    expect(Object.keys(message.data ?? {}).sort()).toEqual([
      'consultationId',
      'expiresAt',
      'fee',
      'patientName',
      'type',
    ]);
  });

  it('addresses every registered device in one message', () => {
    const message = ringMessage(['tok-1', 'tok-2', 'tok-3'], PAYLOAD);
    expect(message.tokens).toEqual(['tok-1', 'tok-2', 'tok-3']);
  });

  it('clamps the TTL rather than sending a negative one for an expired ring', () => {
    const message = ringMessage(['tok-1'], {
      ...PAYLOAD,
      expiresAt: new Date(Date.now() - 10_000),
    });

    // FCM rejects a negative TTL outright, which would turn a late ring into an
    // exception in the fan-out rather than a message nobody needed.
    expect(message.android?.ttl).toBe(0);
  });
});
