/**
 * Calendar boundaries in Asia/Kolkata.
 *
 * Every "today" and "this month" figure on this platform is an **Indian calendar
 * period**, not a rolling window and not UTC. Everyone reading these screens is in one
 * timezone, and a number that resets at 05:30 is a number nobody trusts — the admin
 * dashboard says so in its own comment, and the doctor's earnings screen has exactly
 * the same problem.
 *
 * Here rather than in one module because two now need it, and a second copy of a
 * timezone calculation is a second chance to be five and a half hours wrong.
 *
 * India has no DST, so a fixed offset is correct and will stay correct. `availability.ts`
 * uses `Intl` instead because it converts *arbitrary* wall-clock times in a schedule,
 * where the zone is configurable and a fixed offset would eventually be wrong. These
 * two functions only ever answer "when did the Indian day begin", which is a fixed
 * offset from UTC by definition.
 */

const IST_OFFSET_MS = 5.5 * 3_600_000;

/** Midnight in Asia/Kolkata, as a UTC instant. */
export function startOfIstDay(now: Date): Date {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);

  return new Date(
    Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST_OFFSET_MS,
  );
}

/** Midnight on the first of the month in Asia/Kolkata, as a UTC instant. */
export function startOfIstMonth(now: Date): Date {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);

  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - IST_OFFSET_MS);
}

/** The instant the Indian day containing `now` ends. Exclusive upper bound material. */
export function endOfIstDay(now: Date): Date {
  return new Date(startOfIstDay(now).getTime() + 86_400_000 - 1);
}
