import { describe, expect, it } from 'vitest';

import {
  DEFAULT_TIMEZONE,
  instantFor,
  isWithinSchedule,
  minutesOfDay,
  nextAvailableSlots,
  validateSchedule,
  zonedNow,
} from './availability';

/**
 * Schedules in Asia/Kolkata.
 *
 * The whole difficulty here is that a schedule is wall-clock and storage is UTC, and
 * India's +05:30 offset means a working day that looks obvious in local time straddles
 * two UTC dates. Every instant below is written in UTC (the `Z`) with the IST reading
 * in a comment, because a test that says `new Date('2026-08-04T10:00')` and means
 * "10am in Kochi" is testing the machine's timezone rather than the code.
 */

const MONDAY_MORNING_IST = new Date('2026-08-03T04:30:00.000Z'); // Mon 10:00 IST
const MONDAY_LUNCHTIME_IST = new Date('2026-08-03T08:00:00.000Z'); // Mon 13:30 IST
const MONDAY_LATE_IST = new Date('2026-08-03T18:00:00.000Z'); // Mon 23:30 IST
const SUNDAY_MORNING_IST = new Date('2026-08-02T04:30:00.000Z'); // Sun 10:00 IST

const NINE_TO_ONE = { start: '09:00', end: '13:00' };
const FOUR_TO_SEVEN = { start: '16:00', end: '19:00' };

const WEEKDAYS = [1, 2, 3, 4, 5].map((dayOfWeek) => ({
  dayOfWeek,
  slots: [NINE_TO_ONE, FOUR_TO_SEVEN],
}));

function schedule(overrides: Parameters<typeof isWithinSchedule>[0]['overrides'] = []) {
  return { timezone: DEFAULT_TIMEZONE, weekly: WEEKDAYS, overrides };
}

describe('minutesOfDay', () => {
  it('parses HH:mm', () => {
    expect(minutesOfDay('00:00')).toBe(0);
    expect(minutesOfDay('09:30')).toBe(570);
    expect(minutesOfDay('23:59')).toBe(1_439);
  });

  it('rejects anything that is not HH:mm', () => {
    for (const bad of ['24:00', '9:00', '09:60', '0900', '', 'noon']) {
      expect(() => minutesOfDay(bad)).toThrow();
    }
  });
});

describe('zonedNow', () => {
  it('reads an instant as wall-clock time in Asia/Kolkata', () => {
    expect(zonedNow(MONDAY_MORNING_IST)).toEqual({
      dayOfWeek: 1,
      minutes: 10 * 60,
      date: '2026-08-03',
    });
  });

  it('rolls the date forward for late-evening IST', () => {
    // 18:30 UTC on the 3rd is midnight on the 4th in Kochi. Getting this wrong is how
    // a Monday-evening slot ends up published on Tuesday.
    expect(zonedNow(new Date('2026-08-03T18:30:00.000Z'))).toEqual({
      dayOfWeek: 2,
      minutes: 0,
      date: '2026-08-04',
    });
  });

  it('reads the same instant differently in another zone', () => {
    expect(zonedNow(MONDAY_MORNING_IST, 'UTC').minutes).toBe(4 * 60 + 30);
  });
});

describe('isWithinSchedule', () => {
  it('is inside a morning slot', () => {
    expect(isWithinSchedule(schedule(), MONDAY_MORNING_IST)).toBe(true);
  });

  it('is outside the lunch gap', () => {
    expect(isWithinSchedule(schedule(), MONDAY_LUNCHTIME_IST)).toBe(false);
  });

  it('is outside late at night', () => {
    expect(isWithinSchedule(schedule(), MONDAY_LATE_IST)).toBe(false);
  });

  it('is outside on a day with no entry at all', () => {
    expect(isWithinSchedule(schedule(), SUNDAY_MORNING_IST)).toBe(false);
  });

  it('treats a slot as half-open', () => {
    // 13:00 IST is the end of the morning slot and must not be inside it, or two
    // back-to-back slots would both claim the same minute.
    const oneOClock = new Date('2026-08-03T07:30:00.000Z');
    expect(isWithinSchedule(schedule(), oneOClock)).toBe(false);

    const noon59 = new Date('2026-08-03T07:29:00.000Z');
    expect(isWithinSchedule(schedule(), noon59)).toBe(true);
  });

  it('an unavailable override blanks the day', () => {
    const holiday = schedule([{ date: '2026-08-03', isUnavailable: true, slots: [] }]);
    expect(isWithinSchedule(holiday, MONDAY_MORNING_IST)).toBe(false);
  });

  it('an override with slots replaces the day rather than adding to it', () => {
    const oneOff = schedule([
      { date: '2026-08-03', isUnavailable: false, slots: [{ start: '13:00', end: '15:00' }] },
    ]);

    // 10:00 was in the weekly schedule and is not in the override.
    expect(isWithinSchedule(oneOff, MONDAY_MORNING_IST)).toBe(false);
    // 13:30 was in the lunch gap and is in the override.
    expect(isWithinSchedule(oneOff, MONDAY_LUNCHTIME_IST)).toBe(true);
  });

  it('an override for a different date does not leak', () => {
    const other = schedule([{ date: '2026-08-04', isUnavailable: true, slots: [] }]);
    expect(isWithinSchedule(other, MONDAY_MORNING_IST)).toBe(true);
  });

  it('an empty schedule is never within', () => {
    expect(
      isWithinSchedule({ timezone: DEFAULT_TIMEZONE, weekly: [], overrides: [] }, MONDAY_MORNING_IST),
    ).toBe(false);
  });
});

describe('instantFor', () => {
  it('resolves a wall-clock time in Asia/Kolkata to the right UTC instant', () => {
    expect(instantFor('2026-08-03', '09:00', DEFAULT_TIMEZONE).toISOString()).toBe(
      '2026-08-03T03:30:00.000Z',
    );
  });

  it('round-trips through zonedNow', () => {
    const instant = instantFor('2026-08-03', '16:00', DEFAULT_TIMEZONE);
    expect(zonedNow(instant)).toEqual({ dayOfWeek: 1, minutes: 16 * 60, date: '2026-08-03' });
  });

  it('handles a zone that actually observes DST', () => {
    // India has none, but this function must not assume that. 12:00 on a July day in
    // London is BST, so 11:00 UTC — not 12:00.
    expect(instantFor('2026-07-15', '12:00', 'Europe/London').toISOString()).toBe(
      '2026-07-15T11:00:00.000Z',
    );
  });
});

describe('nextAvailableSlots', () => {
  it('returns today’s remaining slots first', () => {
    const slots = nextAvailableSlots(schedule(), MONDAY_MORNING_IST, 2);

    expect(slots).toHaveLength(2);
    // The 09:00 slot is still running at 10:00, so it counts as next.
    expect(slots[0]?.startsAt).toBe('2026-08-03T03:30:00.000Z');
    expect(slots[1]?.startsAt).toBe('2026-08-03T10:30:00.000Z');
  });

  it('skips a slot that has already ended today', () => {
    const afterLunch = new Date('2026-08-03T08:00:00.000Z'); // 13:30 IST
    const slots = nextAvailableSlots(schedule(), afterLunch, 1);

    expect(slots[0]?.startsAt).toBe('2026-08-03T10:30:00.000Z'); // 16:00 IST
  });

  it('walks forward past a day with nothing on it', () => {
    // Saturday evening: the next opening is Monday morning, two days later.
    const saturday = new Date('2026-08-01T14:00:00.000Z'); // Sat 19:30 IST
    const slots = nextAvailableSlots(schedule(), saturday, 1);

    expect(slots[0]?.startsAt).toBe('2026-08-03T03:30:00.000Z');
  });

  it('respects an unavailable override', () => {
    const holiday = schedule([{ date: '2026-08-03', isUnavailable: true, slots: [] }]);
    const sunday = new Date('2026-08-02T04:30:00.000Z');

    // Monday is off, so the first opening is Tuesday 09:00 IST.
    expect(nextAvailableSlots(holiday, sunday, 1)[0]?.startsAt).toBe('2026-08-04T03:30:00.000Z');
  });

  it('returns nothing for an empty schedule rather than looping', () => {
    const empty = { timezone: DEFAULT_TIMEZONE, weekly: [], overrides: [] };
    expect(nextAvailableSlots(empty, MONDAY_MORNING_IST)).toEqual([]);
  });

  it('honours the limit', () => {
    expect(nextAvailableSlots(schedule(), SUNDAY_MORNING_IST, 3)).toHaveLength(3);
  });
});

describe('validateSchedule', () => {
  it('accepts a normal week', () => {
    expect(validateSchedule(WEEKDAYS)).toEqual([]);
  });

  it('rejects a day out of range', () => {
    expect(validateSchedule([{ dayOfWeek: 7, slots: [] }])).toHaveLength(1);
  });

  it('rejects a duplicated day', () => {
    const problems = validateSchedule([
      { dayOfWeek: 1, slots: [NINE_TO_ONE] },
      { dayOfWeek: 1, slots: [FOUR_TO_SEVEN] },
    ]);
    expect(problems).toHaveLength(1);
  });

  it('rejects a slot that ends before it starts', () => {
    const problems = validateSchedule([
      { dayOfWeek: 1, slots: [{ start: '17:00', end: '09:00' }] },
    ]);
    expect(problems[0]).toContain('ends before it starts');
  });

  it('rejects overlapping slots', () => {
    const problems = validateSchedule([
      { dayOfWeek: 1, slots: [{ start: '09:00', end: '13:00' }, { start: '12:00', end: '15:00' }] },
    ]);
    expect(problems[0]).toContain('overlaps');
  });

  it('accepts slots that touch exactly', () => {
    // 09:00–13:00 then 13:00–15:00. Half-open slots make this unambiguous.
    expect(
      validateSchedule([
        { dayOfWeek: 1, slots: [{ start: '09:00', end: '13:00' }, { start: '13:00', end: '15:00' }] },
      ]),
    ).toEqual([]);
  });

  it('reports every problem at once', () => {
    // A doctor fixing a week's schedule should not discover one error per save.
    const problems = validateSchedule([
      { dayOfWeek: 9, slots: [] },
      { dayOfWeek: 1, slots: [{ start: '17:00', end: '09:00' }] },
      { dayOfWeek: 2, slots: [{ start: 'noon', end: '13:00' }] },
    ]);

    expect(problems).toHaveLength(3);
  });
});
