import { APP_TIME_ZONE } from '@/i18n/request';

/**
 * Formatting shared by the admin screens.
 *
 * In one module because every one of these has bitten this codebase once already:
 * a `toLocaleString()` without an explicit timezone renders differently on the server
 * and in the browser, and the resulting hydration mismatch silently detaches every
 * event handler on the page.
 */

/** Paise to rupees. Integer in, string out — no float ever enters the money path. */
export function rupees(paise: number): string {
  return `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

/**
 * A timestamp an operator can act on.
 *
 * Pinned to `en-IN` and Asia/Kolkata. Everyone reading these screens is in one
 * timezone, and a shipping cut-off read in UTC is a parcel that misses the van.
 */
export function stamp(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    timeZone: APP_TIME_ZONE,
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

/** Date only, for the audit log's grouping and the analytics axis. */
export function day(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    timeZone: APP_TIME_ZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
