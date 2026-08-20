import { SHARED_CONSTANTS } from '@dheergayush/contracts';
import type { PresenceStatus } from '@dheergayush/contracts';

/**
 * The presence rule, as one pure function.
 *
 * ```
 * effective = manualOverride ?? (withinSchedule && heartbeat fresh ? 'available' : 'offline')
 * ```
 *
 * This is the whole rule and it lives in exactly one place (docs/data-model.md). The
 * effective status is **computed, never stored** — a stored copy would be a second home
 * for a fact that changes every fifteen seconds, and it goes stale the moment a socket
 * drops without a clean disconnect. `doctorPresence.status` in Mongo is a cache for the
 * sweeper's broadcast, not the answer to "is this doctor available".
 *
 * Getting it wrong is expensive in a specific way: a patient who pays to ring an
 * offline doctor is a refund, a complaint, and a person who needed care and did not
 * get it. So the bias is deliberate — anything uncertain resolves to `offline`.
 */

export interface PresenceInputs {
  /** The doctor's explicit choice, if they made one. Beats everything else. */
  manualOverride?: PresenceStatus | null;
  /** When the last heartbeat arrived. `null` means the doctor has no live socket. */
  lastHeartbeatAt?: Date | null;
  /** Whether `now` falls inside the doctor's published availability. */
  withinSchedule: boolean;
  /** Set by the admin/doctor toggle; a doctor not taking patients is not available. */
  isAcceptingPatients?: boolean;
  now?: Date;
}

export const PRESENCE_GRACE_MS = SHARED_CONSTANTS.PRESENCE_GRACE_MS;

export function isHeartbeatFresh(
  lastHeartbeatAt: Date | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!lastHeartbeatAt) return false;

  const age = now.getTime() - lastHeartbeatAt.getTime();
  // A negative age means the heartbeat is stamped in the future — clock skew between
  // an API instance and Mongo. Treat it as fresh: the doctor is demonstrably sending
  // heartbeats, and flickering them offline over a few hundred milliseconds of skew
  // is exactly the failure this grace period exists to prevent.
  return age < PRESENCE_GRACE_MS;
}

export function resolvePresence(inputs: PresenceInputs): PresenceStatus {
  const now = inputs.now ?? new Date();

  /*
   * `isAcceptingPatients: false` is checked before the override, and that ordering is
   * the one judgement call in this function.
   *
   * The two flags answer different questions — "am I at my desk right now" versus "am
   * I taking new patients at all" — and a doctor who has closed their books is not
   * available to a patient browsing the list, whatever their desk says. An admin who
   * clears the flag during a verification review needs it to hold regardless of what
   * the doctor's own toggle says, which a lower precedence would not give.
   */
  if (inputs.isAcceptingPatients === false) return 'offline';

  // The doctor said so. A doctor who marks themselves busy stays busy inside working
  // hours — the override exists precisely for "I am at my desk but cannot take a call".
  if (inputs.manualOverride) return inputs.manualOverride;

  const live = isHeartbeatFresh(inputs.lastHeartbeatAt, now);
  return inputs.withinSchedule && live ? 'available' : 'offline';
}
