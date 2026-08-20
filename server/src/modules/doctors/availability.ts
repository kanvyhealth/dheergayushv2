import type {
  AvailabilityOverride,
  AvailabilitySlot,
  AvailableSlot,
  WeeklyAvailability,
} from '@dheergayush/contracts';

/**
 * Weekly schedules and date overrides, evaluated in the doctor's timezone.
 *
 * Everything here is pure and side-effect free so the truth table can be tested
 * without a database or a clock (phase 4 verification asks for exactly that).
 *
 * **Timezones are done with `Intl`, not a date library.** A schedule says "Tuesdays,
 * 09:00–13:00" in Asia/Kolkata; the server stores instants in UTC. Converting between
 * the two is the entire problem, and `Intl.DateTimeFormat` with a `timeZone` is the
 * only mechanism in the platform that knows the offset actually in force on a given
 * date. Doing it by adding 5.5 hours works until it does not.
 */

export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

/** `HH:mm`, 00:00–23:59. `24:00` is rejected — an end of "midnight" is `23:59`. */
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidTime(value: string): boolean {
  return TIME_PATTERN.test(value);
}

/**
 * Is this a zone `Intl` actually knows?
 *
 * Asked by `Intl` itself rather than against a list, because a hardcoded list of IANA
 * zones is stale the day a country changes its rules and the platform already depends on
 * the runtime's tzdata for every conversion above. An unknown zone throws `RangeError`
 * here, which is exactly the question being asked.
 *
 * It lives in this file rather than beside its callers because this is where the
 * platform keeps its timezone knowledge — a second validator elsewhere would be a second
 * answer to "is this a real zone".
 */
export function isValidTimezone(value: string): boolean {
  if (!value) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function minutesOfDay(time: string): number {
  const match = TIME_PATTERN.exec(time);
  if (!match) throw new Error(`Not an HH:mm time: ${time}`);
  return Number(match[1]) * 60 + Number(match[2]);
}

export interface ZonedNow {
  /** 0 = Sunday, matching `Date.prototype.getDay` and the data model. */
  dayOfWeek: number;
  /** Minutes since local midnight. */
  minutes: number;
  /** `YYYY-MM-DD` in the target zone, for matching date overrides. */
  date: string;
}

const WEEKDAY_INDEX: Readonly<Record<string, number>> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

/**
 * The wall-clock reading of `instant` in `timezone`.
 *
 * `formatToParts` rather than parsing a formatted string: the parts are labelled, so
 * this does not depend on the locale's ordering, separators, or whether it decides to
 * write the year first.
 */
export function zonedNow(instant: Date, timezone: string = DEFAULT_TIMEZONE): ZonedNow {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(instant);

  const read = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? '';

  // `hour12: false` yields 24 for midnight in some ICU versions rather than 00.
  const hour = Number(read('hour')) % 24;

  return {
    dayOfWeek: WEEKDAY_INDEX[read('weekday')] ?? 0,
    minutes: hour * 60 + Number(read('minute')),
    date: `${read('year')}-${read('month')}-${read('day')}`,
  };
}

function coversMinute(slots: readonly AvailabilitySlot[], minute: number): boolean {
  return slots.some((slot) => {
    const start = minutesOfDay(slot.start);
    const end = minutesOfDay(slot.end);
    // Half-open: a slot ending at 13:00 does not include 13:00, so back-to-back
    // slots neither overlap nor leave a one-minute hole between them.
    return start <= minute && minute < end;
  });
}

export interface Schedule {
  timezone: string;
  weekly: readonly WeeklyAvailability[];
  overrides: readonly AvailabilityOverride[];
}

/**
 * Is `instant` inside the doctor's published availability?
 *
 * A date override wins over the weekly schedule for that date — that is what makes it
 * an override. `isUnavailable` blanks the day entirely (a holiday); an override with
 * slots replaces the day's slots (a one-off clinic).
 */
export function isWithinSchedule(schedule: Schedule, instant: Date = new Date()): boolean {
  const zone = schedule.timezone || DEFAULT_TIMEZONE;
  const { dayOfWeek, minutes, date } = zonedNow(instant, zone);

  const override = schedule.overrides.find((entry) => entry.date.slice(0, 10) === date);
  if (override) {
    if (override.isUnavailable) return false;
    return coversMinute(override.slots ?? [], minutes);
  }

  const day = schedule.weekly.find((entry) => entry.dayOfWeek === dayOfWeek);
  return day ? coversMinute(day.slots, minutes) : false;
}

/**
 * The next few openings, as absolute instants.
 *
 * Shown on the public profile so a patient who arrives outside working hours learns
 * when to come back rather than seeing "offline" and leaving. Walks forward a day at
 * a time and stops at `limit`, so a doctor with an empty schedule costs a bounded
 * amount of work rather than looping to the heat death of the universe.
 */
export function nextAvailableSlots(
  schedule: Schedule,
  from: Date = new Date(),
  limit = 5,
  horizonDays = 14,
): AvailableSlot[] {
  const zone = schedule.timezone || DEFAULT_TIMEZONE;
  const found: AvailableSlot[] = [];

  for (let offset = 0; offset <= horizonDays && found.length < limit; offset += 1) {
    const cursor = new Date(from.getTime() + offset * 86_400_000);
    const { dayOfWeek, date, minutes } = zonedNow(cursor, zone);

    const override = schedule.overrides.find((entry) => entry.date.slice(0, 10) === date);
    const slots = override
      ? override.isUnavailable
        ? []
        : (override.slots ?? [])
      : (schedule.weekly.find((entry) => entry.dayOfWeek === dayOfWeek)?.slots ?? []);

    for (const slot of [...slots].sort((a, b) => minutesOfDay(a.start) - minutesOfDay(b.start))) {
      if (found.length >= limit) break;
      // Today's slots that have already ended are not "next".
      if (offset === 0 && minutesOfDay(slot.end) <= minutes) continue;

      found.push({
        startsAt: instantFor(date, slot.start, zone).toISOString(),
        endsAt: instantFor(date, slot.end, zone).toISOString(),
      });
    }
  }

  return found;
}

/**
 * The UTC instant at which `HH:mm` on `YYYY-MM-DD` occurs in `timezone`.
 *
 * There is no platform API for this, so it is done by inversion: guess that the local
 * reading equals the UTC reading, ask what that guess actually reads as in the zone,
 * and correct by the difference. One correction is enough for every fixed-offset zone;
 * the second pass exists for the DST boundary, where the first correction can land on
 * the other side of the transition. India has no DST, but this function is not the
 * place to hardcode that.
 */
export function instantFor(date: string, time: string, timezone: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  const minutes = minutesOfDay(time);

  let guess = Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1, 0, minutes);

  for (let pass = 0; pass < 2; pass += 1) {
    const reading = zonedNow(new Date(guess), timezone);
    const wanted = Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1, 0, minutes);
    const [ry, rm, rd] = reading.date.split('-').map(Number);
    const actual = Date.UTC(ry ?? 1970, (rm ?? 1) - 1, rd ?? 1, 0, reading.minutes);

    const drift = wanted - actual;
    if (drift === 0) break;
    guess += drift;
  }

  return new Date(guess);
}

/**
 * Rejects a schedule that cannot mean anything.
 *
 * Returns the list of problems rather than throwing, so the caller can report all of
 * them at once — a doctor fixing a week's schedule should not discover one error per
 * save.
 */
export function validateSchedule(weekly: readonly WeeklyAvailability[]): string[] {
  const problems: string[] = [];
  const seenDays = new Set<number>();

  for (const day of weekly) {
    if (!Number.isInteger(day.dayOfWeek) || day.dayOfWeek < 0 || day.dayOfWeek > 6) {
      problems.push(`dayOfWeek must be 0–6, got ${day.dayOfWeek}`);
      continue;
    }
    if (seenDays.has(day.dayOfWeek)) {
      problems.push(`day ${day.dayOfWeek} appears more than once`);
      continue;
    }
    seenDays.add(day.dayOfWeek);

    const sorted = [...day.slots].sort((a, b) => a.start.localeCompare(b.start));
    let previousEnd = -1;

    for (const slot of sorted) {
      if (!isValidTime(slot.start) || !isValidTime(slot.end)) {
        problems.push(`day ${day.dayOfWeek}: ${slot.start}–${slot.end} is not HH:mm`);
        continue;
      }

      const start = minutesOfDay(slot.start);
      const end = minutesOfDay(slot.end);

      if (end <= start) {
        problems.push(`day ${day.dayOfWeek}: ${slot.start}–${slot.end} ends before it starts`);
        continue;
      }
      if (start < previousEnd) {
        problems.push(`day ${day.dayOfWeek}: ${slot.start}–${slot.end} overlaps an earlier slot`);
        continue;
      }
      previousEnd = end;
    }
  }

  return problems;
}
