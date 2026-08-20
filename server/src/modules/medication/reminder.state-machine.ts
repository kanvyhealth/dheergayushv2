import { DoseStatus, ReminderStatus } from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';

/**
 * Two state machines: one for a reminder, one for a dose.
 *
 * Deliberately the same shape as `consultation.state-machine.ts` and
 * `order.state-machine.ts` — one table, and **an illegal transition throws**. It does not
 * log and carry on, and it does not silently no-op. Three state machines that behaved
 * differently would be three things to remember.
 *
 * ```
 * active ⇄ paused
 *   ↘        ↘
 *   completed (system, course ran out)
 *   cancelled (patient stopped it)
 * ```
 */

/** Every status a reminder can legally move to from a given one. */
export const REMINDER_TRANSITIONS: Readonly<Record<ReminderStatus, readonly ReminderStatus[]>> = {
  // Running. The patient may pause or stop it; the sweeper completes it when the course
  // passes `endsOn`.
  active: ['paused', 'completed', 'cancelled'],

  // Silenced, not ended. `completed` is reachable because a course can run out while it
  // is paused — closing it out then is kinder than letting it sit in the list for ever
  // and complete the instant somebody resumes it.
  paused: ['active', 'completed', 'cancelled'],

  /*
    Terminal, both of them, and this is a real decision rather than an omission.

    Dose logs are anchored to the reminder that produced them. Reviving a completed
    reminder would extend a course whose adherence denominator has already been shown to
    the patient, and deleting one would silently change last month's percentage. Both are
    the same failure — one fact with two answers depending on when you asked. A patient
    who wants to carry on creates a new reminder, which starts a new, honest denominator.
  */
  completed: [],
  cancelled: [],
};

/**
 * Statuses from which nothing moves. Kept beside the table rather than inferred, so a
 * status added above has to be classified here.
 */
export const TERMINAL_REMINDER_STATUSES = ['completed', 'cancelled'] as const;

/** Every status a dose can legally move to from a given one. */
export const DOSE_TRANSITIONS: Readonly<Record<DoseStatus, readonly DoseStatus[]>> = {
  // Created by the sweeper when the dose falls due.
  pending: ['taken', 'skipped', 'missed'],

  /*
    The back-fill, and the reason `missed` is a real stored state rather than something
    inferred at read time.

    Somebody who took their medicine and did not reach for their phone should not be
    scored as though they had not. `missed` is what the system believes; `taken` is what
    the patient says, and the patient wins.
  */
  missed: ['taken', 'skipped'],

  // Terminal. A correction after the fact is indistinguishable from gaming the number.
  taken: [],
  skipped: [],
};

/**
 * The statuses a dose may be marked `missed` from.
 *
 * Exported because the sweeper's miss pass is a bulk `updateMany` whose filter *is* this
 * guard — calling `assertDoseTransition` per document would be thousands of round trips.
 * A unit test asserts the filter and the table agree, so the shortcut cannot drift.
 */
export const MISSABLE_DOSE_STATUSES = Object.entries(DOSE_TRANSITIONS)
  .filter(([, allowed]) => allowed.includes('missed'))
  .map(([from]) => from as DoseStatus);

export function canTransitionReminder(from: ReminderStatus, to: ReminderStatus): boolean {
  return REMINDER_TRANSITIONS[from].includes(to);
}

export function canTransitionDose(from: DoseStatus, to: DoseStatus): boolean {
  return DOSE_TRANSITIONS[from].includes(to);
}

export function assertReminderTransition(from: ReminderStatus, to: ReminderStatus): void {
  if (canTransitionReminder(from, to)) return;
  throw new AppException(
    ErrorCode.INVALID_TRANSITION,
    `A reminder cannot move from ${from} to ${to}.`,
    409,
    // Both ends and what was allowed, so a client can say something useful rather than
    // "that didn't work".
    { from, to, allowed: REMINDER_TRANSITIONS[from] },
  );
}

export function assertDoseTransition(from: DoseStatus, to: DoseStatus): void {
  if (canTransitionDose(from, to)) return;
  throw new AppException(
    ErrorCode.INVALID_TRANSITION,
    `A dose cannot move from ${from} to ${to}.`,
    409,
    { from, to, allowed: DOSE_TRANSITIONS[from] },
  );
}

/**
 * Asking for the status something is already in.
 *
 * Pausing an already-paused reminder is a no-op; pausing a completed one is still an
 * error, because those mean different things. Same for tapping "taken" twice on a flaky
 * connection — a retry must not look like a failure.
 */
export function isAlreadySatisfied<T extends string>(current: T, target: T): boolean {
  return current === target;
}
