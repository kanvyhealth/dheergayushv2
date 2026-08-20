import { APP_TIME_ZONE } from '@/i18n/request';

/**
 * Dates and times, formatted once.
 *
 * There were four copies of this before phase 11 — in `records/page.tsx`,
 * `records-client.tsx`, `notification-bell.tsx` and `order-detail.tsx` — each a local
 * `Intl.DateTimeFormat('en-IN', …)` with the time zone pinned by hand. They agreed, but
 * only because somebody kept checking.
 *
 * **The pinning is the point.** An unpinned formatter reads the *server's* zone during
 * SSR and the *browser's* on hydration, so a consultation booked for 9pm renders as two
 * different times in the same second and React logs a hydration mismatch. Every function
 * here takes the zone explicitly and defaults to the app's.
 *
 * The zone argument is why this is a module rather than four constants: a medicine
 * reminder is anchored to its own timezone, so a patient in London looking at an Indian
 * course needs to see "09:00 IST" — not a silently converted 03:30.
 */

/** e.g. "10 Aug 2026" */
export function formatDate(value: string | Date, timeZone: string = APP_TIME_ZONE): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone,
  }).format(toDate(value));
}

/** e.g. "9:00 am" */
export function formatTime(value: string | Date, timeZone: string = APP_TIME_ZONE): string {
  return new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
  }).format(toDate(value));
}

/** e.g. "10 Aug 2026, 9:00 am" */
export function formatDateTime(value: string | Date, timeZone: string = APP_TIME_ZONE): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
  }).format(toDate(value));
}

/**
 * An `HH:mm` wall-clock string, for display.
 *
 * Not an instant — a reminder's times are wall-clock and belong to the reminder's own
 * zone, so converting them through a `Date` would be the bug this exists to avoid.
 * Formatted against a fixed date purely to get the locale's 12-hour rendering.
 */
export function formatClockTime(time: string): string {
  const [hours, minutes] = time.split(':').map(Number);
  const reference = new Date(Date.UTC(2000, 0, 1, hours ?? 0, minutes ?? 0));

  return new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  }).format(reference);
}

function toDate(value: string | Date): Date {
  return value instanceof Date ? value : new Date(value);
}
