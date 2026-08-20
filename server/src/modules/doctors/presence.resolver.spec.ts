import { describe, expect, it } from 'vitest';
import type { PresenceStatus } from '@dheergayush/contracts';

import { PRESENCE_GRACE_MS, isHeartbeatFresh, resolvePresence } from './presence.resolver';

/**
 * The presence truth table, exhaustively.
 *
 * The phase-4 verification asks for this by name, and the reason is commercial as much
 * as technical: a patient who pays to ring an offline doctor is a refund, a complaint,
 * and a person who needed care and did not get it. Every combination of the three
 * inputs is enumerated below rather than sampled, because the interesting cases are
 * exactly the ones nobody thinks to write by hand.
 */

const NOW = new Date('2026-08-06T10:00:00.000Z');
const FRESH = new Date(NOW.getTime() - 5_000);
const STALE = new Date(NOW.getTime() - PRESENCE_GRACE_MS - 1);

describe('isHeartbeatFresh', () => {
  it('is false with no heartbeat at all', () => {
    expect(isHeartbeatFresh(null, NOW)).toBe(false);
    expect(isHeartbeatFresh(undefined, NOW)).toBe(false);
  });

  it('is true inside the grace period and false outside it', () => {
    expect(isHeartbeatFresh(FRESH, NOW)).toBe(true);
    expect(isHeartbeatFresh(STALE, NOW)).toBe(false);
  });

  it('treats the boundary itself as stale', () => {
    // Exactly `PRESENCE_GRACE_MS` old. Half-open, so three heartbeat intervals of 15s
    // fit inside the window and the third one landing late does not flip the doctor.
    const boundary = new Date(NOW.getTime() - PRESENCE_GRACE_MS);
    expect(isHeartbeatFresh(boundary, NOW)).toBe(false);
  });

  it('tolerates a heartbeat stamped in the future', () => {
    // Clock skew between an API instance and Mongo. The doctor is demonstrably
    // sending heartbeats; flickering them offline over 200ms of drift is exactly
    // what the grace period exists to prevent.
    expect(isHeartbeatFresh(new Date(NOW.getTime() + 2_000), NOW)).toBe(true);
  });
});

describe('resolvePresence — the full truth table', () => {
  const overrides: (PresenceStatus | null)[] = [null, 'available', 'busy', 'offline'];
  const heartbeats: [string, Date | null][] = [
    ['none', null],
    ['fresh', FRESH],
    ['stale', STALE],
  ];

  for (const manualOverride of overrides) {
    for (const [heartbeatLabel, lastHeartbeatAt] of heartbeats) {
      for (const withinSchedule of [true, false]) {
        const label =
          `override=${manualOverride ?? 'none'} heartbeat=${heartbeatLabel} ` +
          `schedule=${withinSchedule ? 'in' : 'out'}`;

        it(label, () => {
          const actual = resolvePresence({
            manualOverride,
            lastHeartbeatAt,
            withinSchedule,
            now: NOW,
          });

          // The rule, restated independently of the implementation. If this expression
          // and `resolvePresence` ever disagree, one of them is wrong and the test says
          // which combination revealed it.
          const expected: PresenceStatus =
            manualOverride ??
            (withinSchedule && heartbeatLabel === 'fresh' ? 'available' : 'offline');

          expect(actual).toBe(expected);
        });
      }
    }
  }
});

describe('resolvePresence — the cases that cost money', () => {
  it('a doctor with a live socket inside their hours is available', () => {
    expect(
      resolvePresence({ lastHeartbeatAt: FRESH, withinSchedule: true, now: NOW }),
    ).toBe('available');
  });

  it('a doctor whose socket died is offline even inside their hours', () => {
    // The whole point of the sweeper. A dropped connection with no clean disconnect —
    // a closed laptop lid, a train tunnel, a SIGKILL — must not leave a doctor
    // ringable.
    expect(
      resolvePresence({ lastHeartbeatAt: STALE, withinSchedule: true, now: NOW }),
    ).toBe('offline');
  });

  it('a live doctor outside their published hours is offline', () => {
    expect(
      resolvePresence({ lastHeartbeatAt: FRESH, withinSchedule: false, now: NOW }),
    ).toBe('offline');
  });

  it('manual busy holds inside working hours', () => {
    // Phase-4 verification, by name: "doctor sets Busy manually; assert it stays Busy
    // even inside working hours." The override exists for "I am at my desk and cannot
    // take a call", which the schedule cannot express.
    expect(
      resolvePresence({
        manualOverride: 'busy',
        lastHeartbeatAt: FRESH,
        withinSchedule: true,
        now: NOW,
      }),
    ).toBe('busy');
  });

  it('manual available holds outside working hours', () => {
    // The mirror case: a doctor who opens the app at 22:00 to take one more call.
    expect(
      resolvePresence({
        manualOverride: 'available',
        lastHeartbeatAt: FRESH,
        withinSchedule: false,
        now: NOW,
      }),
    ).toBe('available');
  });

  it('manual available with no socket is still available — and that is deliberate', () => {
    // The doctor said so. Ringing them is then a real attempt that may time out, which
    // is a better outcome than silently hiding a doctor who is trying to be reachable.
    expect(
      resolvePresence({
        manualOverride: 'available',
        lastHeartbeatAt: null,
        withinSchedule: true,
        now: NOW,
      }),
    ).toBe('available');
  });

  it('isAcceptingPatients: false beats every other input, including the override', () => {
    for (const manualOverride of [null, 'available', 'busy', 'offline'] as const) {
      expect(
        resolvePresence({
          manualOverride,
          lastHeartbeatAt: FRESH,
          withinSchedule: true,
          isAcceptingPatients: false,
          now: NOW,
        }),
      ).toBe('offline');
    }
  });

  it('isAcceptingPatients: true changes nothing on its own', () => {
    expect(
      resolvePresence({
        lastHeartbeatAt: FRESH,
        withinSchedule: true,
        isAcceptingPatients: true,
        now: NOW,
      }),
    ).toBe('available');
  });

  it('defaults to offline when it knows nothing', () => {
    expect(resolvePresence({ withinSchedule: false })).toBe('offline');
  });
});
