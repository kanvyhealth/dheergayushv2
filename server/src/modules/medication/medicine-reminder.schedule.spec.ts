import { describe, expect, it } from 'vitest';

import { nextOccurrence, type ScheduleSpec } from './medicine-reminder.schedule';

/**
 * The schedule maths, without a clock or a database.
 *
 * Following the convention `availability.spec.ts` set: **every instant is written in UTC
 * with a `Z`, and the local reading is a comment.** Constructing "the moment that is 9am
 * in Kochi" from a local `Date` tests the machine's timezone rather than the code.
 */

const KOLKATA = 'Asia/Kolkata';

function spec(overrides: Partial<ScheduleSpec> = {}): ScheduleSpec {
  return {
    times: ['09:00', '21:00'],
    timezone: KOLKATA,
    daysOfWeek: [],
    startsOn: '2026-08-01',
    endsOn: null,
    ...overrides,
  };
}

describe('nextOccurrence', () => {
  it('finds the next slot later the same day', () => {
    // 2026-08-10T02:00Z is 07:30 IST. The 09:00 dose is still ahead.
    const next = nextOccurrence(spec(), new Date('2026-08-10T02:00:00Z'));

    expect(next?.localDate).toBe('2026-08-10');
    expect(next?.localTime).toBe('09:00');
    // 09:00 IST is 03:30Z.
    expect(next?.instant.toISOString()).toBe('2026-08-10T03:30:00.000Z');
  });

  it('rolls to the first slot of the next day once the last has passed', () => {
    // 2026-08-10T16:00Z is 21:30 IST — past the evening dose.
    const next = nextOccurrence(spec(), new Date('2026-08-10T16:00:00Z'));

    expect(next?.localDate).toBe('2026-08-11');
    expect(next?.localTime).toBe('09:00');
  });

  /**
   * The one that matters most.
   *
   * With `>=` instead of `>`, the occurrence that has just fired comes back, `nextDueAt`
   * never advances, and the sweeper re-reads the same reminder every minute for ever —
   * silently, because the dose dedupe index swallows every retry without an error. The
   * only symptom would be a `warn` line hours later.
   */
  it('is strictly after, so a dose cannot re-fire for ever', () => {
    const exactlyDue = new Date('2026-08-10T03:30:00Z'); // 09:00 IST to the millisecond
    const next = nextOccurrence(spec(), exactlyDue);

    expect(next?.localTime).toBe('21:00');
    expect(next?.instant.getTime()).toBeGreaterThan(exactlyDue.getTime());
  });

  it('does not fire before the course starts', () => {
    const next = nextOccurrence(
      spec({ startsOn: '2026-09-01' }),
      new Date('2026-08-10T02:00:00Z'),
    );

    expect(next?.localDate).toBe('2026-09-01');
    expect(next?.localTime).toBe('09:00');
  });

  it('returns null once the course has ended', () => {
    // Ends on the 10th; asked after the last dose of the 10th has passed.
    const next = nextOccurrence(
      spec({ endsOn: '2026-08-10' }),
      new Date('2026-08-10T16:00:00Z'),
    );

    expect(next).toBeNull();
  });

  it('skips days outside the mask', () => {
    // 2026-08-10 is a Monday. Mondays only.
    const mondaysOnly = spec({ times: ['09:00'], daysOfWeek: [1] });

    // Asked on Monday evening, the next is the following Monday.
    const next = nextOccurrence(mondaysOnly, new Date('2026-08-10T16:00:00Z'));

    expect(next?.localDate).toBe('2026-08-17');
    expect(new Date(`${next?.localDate}T00:00:00Z`).getUTCDay()).toBe(1);
  });

  it('returns null rather than looping when the mask can never be met', () => {
    // An empty `times` is the reachable version of an unsatisfiable spec; the horizon
    // guard covers the rest. Either way the answer is null, not a hung request.
    expect(nextOccurrence(spec({ times: [] }), new Date('2026-08-10T02:00:00Z'))).toBeNull();
  });

  it('handles both ends of the day', () => {
    const midnight = nextOccurrence(
      spec({ times: ['00:00'] }),
      new Date('2026-08-09T20:00:00Z'), // 01:30 IST on the 10th
    );
    expect(midnight?.localDate).toBe('2026-08-11');
    expect(midnight?.localTime).toBe('00:00');

    const lastMinute = nextOccurrence(
      spec({ times: ['23:59'] }),
      new Date('2026-08-10T02:00:00Z'), // 07:30 IST
    );
    expect(lastMinute?.localTime).toBe('23:59');
    // 23:59 IST is 18:29Z the same day.
    expect(lastMinute?.instant.toISOString()).toBe('2026-08-10T18:29:00.000Z');
  });

  /**
   * A zone that actually observes DST, exercising `instantFor`'s second correction pass.
   * India has none, which is exactly why it cannot be the only zone under test.
   */
  it('crosses a spring-forward boundary without going backwards', () => {
    // London goes forward at 01:00 UTC on 2026-03-29.
    const london = spec({ times: ['09:00'], timezone: 'Europe/London', startsOn: '2026-03-01' });

    const before = nextOccurrence(london, new Date('2026-03-28T12:00:00Z'));
    const after = nextOccurrence(london, new Date('2026-03-29T12:00:00Z'));

    expect(before?.localDate).toBe('2026-03-29');
    expect(after?.localDate).toBe('2026-03-30');
    // 09:00 BST is 08:00Z — the offset moved, and the wall-clock time did not.
    expect(after?.instant.toISOString()).toBe('2026-03-30T08:00:00.000Z');
    expect(after?.instant.getTime()).toBeGreaterThan(before?.instant.getTime() ?? 0);
  });

  /**
   * The timezone-change case, spelled out because it is the behaviour a traveller sees.
   *
   * Recomputing from *now* means a dose whose wall-clock time has already passed today in
   * the new zone is skipped rather than fired retroactively.
   */
  it('does not re-fire today after a move west', () => {
    const now = new Date('2026-08-10T08:30:00Z'); // 14:00 IST, 09:30 BST

    const stillIndian = nextOccurrence(spec(), now);
    expect(stillIndian?.localTime).toBe('21:00');
    expect(stillIndian?.localDate).toBe('2026-08-10');

    // Same schedule, now anchored to London: 09:00 has already gone today there too, so
    // the next is the evening dose — not a retroactive morning one.
    const moved = nextOccurrence(spec({ timezone: 'Europe/London' }), now);
    expect(moved?.localTime).toBe('21:00');
    expect(moved?.localDate).toBe('2026-08-10');
    expect(moved?.instant.toISOString()).toBe('2026-08-10T20:00:00.000Z');
  });

  it('sorts and ignores malformed times', () => {
    const next = nextOccurrence(
      spec({ times: ['21:00', 'not-a-time', '09:00'] }),
      new Date('2026-08-10T02:00:00Z'),
    );

    expect(next?.localTime).toBe('09:00');
  });
});
