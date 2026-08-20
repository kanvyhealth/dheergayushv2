import { instantFor, isValidTime, zonedNow } from '../doctors/availability';

/**
 * When the next dose falls due.
 *
 * Pure and dependency-free, like `availability.ts` next door, so the whole truth table
 * can be tested without a clock or a database. It is also the **only** place that turns
 * a schedule into an instant — `RemindersService.refreshNextDue` is the only caller, and
 * `nextDueAt` has exactly one writer as a result.
 *
 * **Why a stored instant at all.** The natural query — "every reminder one of whose
 * `HH:mm` times is now, in that reminder's own timezone" — cannot be indexed, because
 * the comparison depends on a per-document field. Precomputing the next occurrence into
 * a UTC field turns the sweeper's question into an indexed range scan. That is derived
 * state, which is why it has one writer and why this function is pure: the cache can
 * always be rebuilt from the schedule, so it is not a second home for a fact.
 */

export interface ScheduleSpec {
  /** Wall-clock `HH:mm` times in `timezone`. */
  times: readonly string[];
  timezone: string;
  /** 0 = Sunday. Empty means every day. */
  daysOfWeek: readonly number[];
  /** `YYYY-MM-DD`, inclusive, read in `timezone`. */
  startsOn: string;
  /** `YYYY-MM-DD`, inclusive. Null means the course has no end. */
  endsOn: string | null;
}

export interface Occurrence {
  instant: Date;
  localDate: string;
  localTime: string;
}

/**
 * How far forward to look before giving up.
 *
 * A guard, not a policy. A schedule whose `daysOfWeek` can never be satisfied — or one
 * corrupted by a future bug — would otherwise walk forward for ever inside a request. A
 * year and a bit is past any real course, and returning `null` is the same answer the
 * caller already handles for a finished course.
 */
const HORIZON_DAYS = 370;

/** `YYYY-MM-DD` + n days, done in UTC so no local offset can shift the date. */
function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const shifted = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, (day ?? 1) + days));
  return shifted.toISOString().slice(0, 10);
}

/** 0 = Sunday, matching `zonedNow` and the data model. */
function dayOfWeekFor(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1)).getUTCDay();
}

/**
 * The first occurrence **strictly after** `after`.
 *
 * Strictly, and this is the single most important line in the feature. With `>=`, the
 * occurrence that has just fired is returned again, `nextDueAt` never advances, and the
 * sweeper re-reads the same reminder every minute for ever — silently, because the
 * dose-log dedupe index swallows every retry without an error. There is a test for it.
 *
 * Returns `null` when the course is over, which the caller turns into `completed`.
 */
export function nextOccurrence(spec: ScheduleSpec, after: Date): Occurrence | null {
  const times = [...spec.times].filter(isValidTime).sort();
  if (times.length === 0) return null;

  // Start from the later of "today where the patient is" and the course start, so a
  // reminder created for next month does not walk a month of days one at a time.
  const today = zonedNow(after, spec.timezone).date;
  let date = today > spec.startsOn ? today : spec.startsOn;

  for (let step = 0; step <= HORIZON_DAYS; step += 1, date = addDays(date, 1)) {
    if (spec.endsOn && date > spec.endsOn) return null;
    if (spec.daysOfWeek.length > 0 && !spec.daysOfWeek.includes(dayOfWeekFor(date))) continue;

    for (const time of times) {
      const instant = instantFor(date, time, spec.timezone);
      if (instant.getTime() > after.getTime()) {
        return { instant, localDate: date, localTime: time };
      }
    }
  }

  return null;
}
