import type { AdherenceSummary, DoseStatus } from '@dheergayush/contracts';

/**
 * Turning dose counts into the number a patient sees.
 *
 * Pure, so the two judgement calls in it can be tested without a database — and both are
 * judgement calls rather than arithmetic, which is why they live in a file of their own
 * with their reasoning attached.
 *
 * Nothing here is stored. Dose rows stay individually correctable (`missed → taken` when
 * somebody took their medicine and did not reach for their phone), so a stored total
 * would need invalidating on every write and would become a second home for a fact that
 * is already fully determined by the rows.
 */

export type DoseCounts = Record<DoseStatus, number>;

export interface AdherenceInput {
  counts: DoseCounts;
  from: Date;
  to: Date;
  /** Local dates, most recent first, in which every dose that came due was taken. */
  perfectDaysDescending: readonly string[];
  /** Yesterday's local date. The streak is counted back from here — see below. */
  yesterday: string;
}

/** `YYYY-MM-DD` minus one day, in UTC so no local offset can shift the date. */
function previousDay(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  const shifted = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, (day ?? 1) - 1));
  return shifted.toISOString().slice(0, 10);
}

export function summarise(input: AdherenceInput): AdherenceSummary {
  const { counts } = input;

  /*
    `pending` is excluded from the denominator.

    A dose whose moment has not arrived yet is not a dose that was failed. Counting it
    would mean somebody's adherence falls every time the clock ticks past midnight and a
    fresh day of doses is created, which is the opposite of what the number means.
  */
  const decided = counts.taken + counts.skipped + counts.missed;

  return {
    from: input.from.toISOString(),
    to: input.to.toISOString(),
    taken: counts.taken,
    skipped: counts.skipped,
    missed: counts.missed,
    pending: counts.pending,
    /*
      Null at a zero denominator, not 0 and not 100.

      Showing "0% adherence" to somebody who set up their first reminder an hour ago is a
      lie, and it is the kind of lie that costs the number its credibility permanently —
      once a patient has seen it be wrong, they stop reading it. Null is the honest
      answer and the client renders "not enough yet".
    */
    adherencePercent: decided === 0 ? null : Math.round((counts.taken / decided) * 100),
    streakDays: streakFrom(input.perfectDaysDescending, input.yesterday),
  };
}

/**
 * Consecutive whole days, counting back from **yesterday**, in which every dose that came
 * due was taken.
 *
 * Yesterday rather than today, because today is still in progress: a patient at 09:30 who
 * has taken their morning dose and has an evening one outstanding has not broken
 * anything, and a streak that resets at midnight and heals at bedtime is a number nobody
 * can trust. A day with no doses at all — a `daysOfWeek` gap — is not "perfect" and is not
 * in the list, so it ends the streak rather than silently extending it.
 */
function streakFrom(perfectDaysDescending: readonly string[], yesterday: string): number {
  const perfect = new Set(perfectDaysDescending);
  let streak = 0;
  let cursor = yesterday;

  while (perfect.has(cursor)) {
    streak += 1;
    cursor = previousDay(cursor);
  }

  return streak;
}
