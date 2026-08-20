import { ConsultationStatus } from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';

/**
 * The consultation state machine.
 *
 * This is the file phase 5 exists for. v1 kept consultation state across three Firestore
 * collections, let the browser write it, and had no notion of an illegal transition — so
 * a call could be "completed" in one place and "ringing" in another, and nobody could say
 * which was true. Here there is one status field, one table below, and **an illegal
 * transition throws**. It does not log a warning and carry on; it does not silently
 * no-op. A caller that wanted a transition it cannot have has a bug, and the bug should
 * surface where it happened rather than three screens later.
 *
 * The table is the diagram from `docs/data-model.md`, transcribed:
 *
 * ```
 * created → awaiting_payment → ringing → accepted → in_call → completed
 *                                      ↘ rejected
 *                                      ↘ timeout
 *                                      ↘ cancelled
 *                                      ↘ failed → refunded
 * ```
 */

/** Every status a consultation can legally move to from a given one. */
export const TRANSITIONS: Readonly<Record<ConsultationStatus, readonly ConsultationStatus[]>> = {
  // A free follow-up skips payment entirely and rings immediately; a paid one waits.
  created: ['awaiting_payment', 'ringing', 'cancelled'],

  // Only a verified webhook moves this to `ringing` (CLAUDE.md rule 4). `failed` is a
  // payment that Razorpay told us failed; `cancelled` is the patient backing out.
  awaiting_payment: ['ringing', 'cancelled', 'failed'],

  // The doctor's phone is ringing. Four ways out, and three of them owe a refund.
  ringing: ['accepted', 'rejected', 'timeout', 'cancelled', 'failed'],

  // Accepted but not yet connected. `failed` covers a token error or a peer that never
  // arrived — the call was paid for and did not happen.
  accepted: ['in_call', 'failed', 'cancelled'],

  // Mid-call. `failed` here is a video breakdown, which is refundable.
  in_call: ['completed', 'failed'],

  // Terminal. A completed consultation is a clinical record; nothing rewrites it.
  completed: [],
  rejected: ['refunded'],
  timeout: ['refunded'],
  cancelled: ['refunded'],
  failed: ['refunded'],
  refunded: [],
};

/**
 * Statuses that owe the patient their money back.
 *
 * Kept beside the table rather than in the refund service so the two cannot drift: a
 * status added to the diagram has to be classified here, and the compiler will not let
 * you forget because `TRANSITIONS` is exhaustively keyed.
 */
export const REFUNDABLE_STATUSES: readonly ConsultationStatus[] = [
  'rejected',
  'timeout',
  'cancelled',
  'failed',
];

/** Nothing moves out of these. */
export const TERMINAL_STATUSES: readonly ConsultationStatus[] = ['completed', 'refunded'];

export function isTerminal(status: ConsultationStatus): boolean {
  return TERMINAL_STATUSES.includes(status);
}

export function canTransition(from: ConsultationStatus, to: ConsultationStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/**
 * Asserts a transition is legal, throwing `CONFLICT` when it is not.
 *
 * The message names both ends. A 409 that says only "invalid state" costs whoever reads
 * the log a database query to find out what the state actually was.
 */
export function assertTransition(
  from: ConsultationStatus,
  to: ConsultationStatus,
): void {
  if (canTransition(from, to)) return;

  throw new AppException(
    ErrorCode.INVALID_TRANSITION,
    `A consultation cannot move from ${from} to ${to}.`,
    409,
    { from, to, allowed: TRANSITIONS[from] },
  );
}

/**
 * The call sweeper's query, as a value rather than an inline literal.
 *
 * Extracted so `call-liveness.int-spec.ts` can run the real filter against a real
 * MongoDB. Every interesting thing about it is a MongoDB semantic that no fake model
 * reproduces: `$nor` over a field that is *missing* on a participant who has never sent
 * a heartbeat, and `$gt` against `null`. Get either wrong and the sweeper either ends
 * every live call or none of them, and both are silent.
 *
 * The rule it encodes: **both** sides must have been silent since `cutoff`. One
 * participant waiting while the other reconnects is the normal shape of a rejoin, and
 * the one still waiting is evidence the call is still wanted.
 */
export function stuckCallFilter(cutoff: Date): Record<string, unknown> {
  return {
    status: 'in_call',
    // Joined before the cutoff, so a grace window has had time to elapse at all.
    // Without it, every call that started in the last 90 seconds is a candidate.
    'timestamps.joinedAt': { $lte: cutoff },
    $nor: [
      { 'participants.patientLastSeenAt': { $gt: cutoff } },
      { 'participants.doctorLastSeenAt': { $gt: cutoff } },
    ],
  };
}

/**
 * Whether a transition is *already satisfied* — the caller asked for a state the
 * consultation is in.
 *
 * This is what makes the transition endpoints idempotent (phase 5, task 11). A doctor
 * whose "Accept" tap was retried by a flaky network must get the same consultation back,
 * not a 409 that makes them think it failed. It is deliberately **not** the same as
 * allowing the transition: `accept` on an already-accepted consultation is a no-op, but
 * `accept` on a completed one is still an error, because those mean different things.
 */
export function isAlreadySatisfied(
  current: ConsultationStatus,
  target: ConsultationStatus,
): boolean {
  return current === target;
}
