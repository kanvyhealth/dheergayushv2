import { ORDER_STATUS_VALUES } from '@dheergayush/contracts';
import type { OrderStatus } from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';

/**
 * The order lifecycle.
 *
 * Deliberately the same shape as `consultation.state-machine.ts`: one table, and **an
 * illegal transition throws**. It does not log and carry on, and it does not silently
 * no-op. Two state machines that behave differently would be two things to remember,
 * and the consultation one exists because v1 had none.
 *
 * ```
 * pending_payment → confirmed → packed → shipped → out_for_delivery → delivered
 *                 ↘ cancelled            ↘ cancelled
 *                                                              delivered → returned
 *   cancelled / returned → refunded
 * ```
 */
export const ORDER_TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  // Awaiting the webhook. `confirmed` is the only way forward and only a verified
  // webhook takes it (rule 4); `cancelled` is the customer backing out, or the
  // reservation expiring before they paid.
  pending_payment: ['confirmed', 'cancelled'],

  // Paid, and the stock is ours. Cancellable until it is packed (task 13) — after
  // that somebody has physically made up a parcel.
  confirmed: ['packed', 'cancelled'],

  // Made up and labelled. **No cancel from here**: the goods have left the shelf and
  // the customer's route is a return, which is a different thing with different money.
  packed: ['shipped', 'cancelled'],

  shipped: ['out_for_delivery', 'returned'],
  out_for_delivery: ['delivered', 'returned'],

  // Not terminal. A patient who receives the wrong thing returns it.
  delivered: ['returned'],

  // Both owe money back, and `refunded` is where that is recorded.
  cancelled: ['refunded'],
  returned: ['refunded'],

  refunded: [],
};

/**
 * Statuses from which stock must be **returned to the shelf**.
 *
 * Kept beside the table so a status added to the diagram has to be classified, rather
 * than quietly defaulting to "keeps the stock" — which is the direction that invents
 * inventory the warehouse does not have.
 */
export const RESTOCKING_STATUSES: readonly OrderStatus[] = ['cancelled', 'returned'];

/** Where the customer can still stop it themselves (task 13). */
export const CUSTOMER_CANCELLABLE: readonly OrderStatus[] = ['pending_payment', 'confirmed'];

export const ORDER_TERMINAL_STATUSES: readonly OrderStatus[] = ['refunded'];

export function canTransitionOrder(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_TRANSITIONS[from].includes(to);
}

/**
 * Asserts a transition is legal, throwing `409 INVALID_TRANSITION` when it is not.
 *
 * The message names both ends and lists what *was* allowed. A 409 that says only
 * "invalid state" costs whoever reads the log a database query to find out what the
 * state actually was.
 */
export function assertOrderTransition(from: OrderStatus, to: OrderStatus): void {
  if (canTransitionOrder(from, to)) return;

  throw new AppException(
    ErrorCode.INVALID_TRANSITION,
    `An order cannot move from ${from} to ${to}.`,
    409,
    { from, to, allowed: ORDER_TRANSITIONS[from] },
  );
}

/** The caller asked for the state it is already in — a retried tap, not an error. */
export function isOrderAlreadySatisfied(current: OrderStatus, target: OrderStatus): boolean {
  return current === target;
}

/** Every status, for the exhaustive spec. Re-exported so the test cannot drift. */
export const ALL_ORDER_STATUSES: readonly OrderStatus[] = ORDER_STATUS_VALUES;
