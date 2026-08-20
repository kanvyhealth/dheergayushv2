import { describe, expect, it } from 'vitest';
import type { OrderStatus } from '@dheergayush/contracts';

import { AppException } from '../../common/errors';
import {
  ALL_ORDER_STATUSES,
  CUSTOMER_CANCELLABLE,
  ORDER_TERMINAL_STATUSES,
  ORDER_TRANSITIONS,
  RESTOCKING_STATUSES,
  assertOrderTransition,
  canTransitionOrder,
} from './order.state-machine';

/**
 * Every pair, not a sample.
 *
 * The same approach as the consultation machine, for the same reason: `delivered →
 * pending_payment` is not a transition anybody writes a test for deliberately, and it
 * is exactly what a careless `$set` introduces. Nine statuses means 81 pairs, and
 * enumerating them costs nothing.
 */

const PAIRS = ALL_ORDER_STATUSES.flatMap((from) =>
  ALL_ORDER_STATUSES.map((to) => [from, to] as const),
);

describe('the order state machine', () => {
  it('covers every status in the contract', () => {
    // If a status is added to the enum and not to the table, `ORDER_TRANSITIONS[from]`
    // is undefined and every check below throws unhelpfully. Catch it here instead.
    for (const status of ALL_ORDER_STATUSES) {
      expect(ORDER_TRANSITIONS[status], `no row for ${status}`).toBeDefined();
    }

    expect(Object.keys(ORDER_TRANSITIONS).sort()).toEqual([...ALL_ORDER_STATUSES].sort());
  });

  it.each(PAIRS)('%s → %s behaves the same whether asked or asserted', (from, to) => {
    const allowed = canTransitionOrder(from, to);

    if (allowed) {
      expect(() => assertOrderTransition(from, to)).not.toThrow();
      return;
    }

    // Throws, with a stable code and both ends named.
    try {
      assertOrderTransition(from, to);
      expect.unreachable(`${from} → ${to} should have thrown`);
    } catch (error) {
      expect(error).toBeInstanceOf(AppException);
      expect((error as AppException).code).toBe('INVALID_TRANSITION');
      expect((error as AppException).getStatus()).toBe(409);
      expect((error as AppException).details).toMatchObject({ from, to });
    }
  });

  it('never allows a status to transition to itself', () => {
    // Idempotency is handled by `isOrderAlreadySatisfied`, not by a self-edge. A
    // self-edge in the table would let a retry re-run the side effects — restocking
    // a cancelled order twice, for instance.
    for (const status of ALL_ORDER_STATUSES) {
      expect(canTransitionOrder(status, status), `${status} → itself`).toBe(false);
    }
  });

  it('reaches every status from pending_payment', () => {
    // A status nothing can reach is dead code in the enum, and a client switching on
    // it is writing a branch that never runs.
    const seen = new Set<string>(['pending_payment']);
    const queue: OrderStatus[] = ['pending_payment'];

    while (queue.length > 0) {
      const current = queue.shift() as OrderStatus;

      for (const next of ORDER_TRANSITIONS[current]) {
        if (seen.has(next)) continue;
        seen.add(next);
        queue.push(next);
      }
    }

    expect([...seen].sort()).toEqual([...ALL_ORDER_STATUSES].sort());
  });

  it('lets nothing out of a terminal status, and only those', () => {
    for (const status of ALL_ORDER_STATUSES) {
      const isTerminal = ORDER_TRANSITIONS[status].length === 0;
      expect(isTerminal, `${status}`).toBe(ORDER_TERMINAL_STATUSES.includes(status));
    }
  });

  it('routes exactly the restocking statuses to refunded', () => {
    for (const status of RESTOCKING_STATUSES) {
      expect(canTransitionOrder(status, 'refunded'), `${status} → refunded`).toBe(true);
    }

    // And nothing else does. A path to `refunded` that skips cancelled/returned would
    // be money going back without the stock coming back.
    for (const status of ALL_ORDER_STATUSES) {
      if (RESTOCKING_STATUSES.includes(status)) continue;
      expect(canTransitionOrder(status, 'refunded'), `${status} → refunded`).toBe(false);
    }
  });

  it('only confirms from pending_payment', () => {
    // `confirmed` is where stock is taken and money is recognised. Exactly one edge
    // leads into it, and the webhook is the only caller.
    const into = ALL_ORDER_STATUSES.filter((from) => canTransitionOrder(from, 'confirmed'));
    expect(into).toEqual(['pending_payment']);
  });

  it('stops the customer cancelling once it is packed (task 13)', () => {
    expect(CUSTOMER_CANCELLABLE).toEqual(['pending_payment', 'confirmed']);

    // The table still permits `packed → cancelled` — a human in the warehouse may need
    // to pull a parcel — but a *shipped* order cannot be cancelled by anybody. Past
    // that point the route is a return, which is a different flow with different money.
    expect(canTransitionOrder('packed', 'cancelled')).toBe(true);
    expect(canTransitionOrder('shipped', 'cancelled')).toBe(false);
    expect(canTransitionOrder('out_for_delivery', 'cancelled')).toBe(false);
    expect(canTransitionOrder('delivered', 'cancelled')).toBe(false);
  });

  it('cannot go backwards through fulfilment', () => {
    // Each of these would mean a parcel un-packing itself.
    const backwards: [string, string][] = [
      ['confirmed', 'pending_payment'],
      ['packed', 'confirmed'],
      ['shipped', 'packed'],
      ['out_for_delivery', 'shipped'],
      ['delivered', 'out_for_delivery'],
    ];

    for (const [from, to] of backwards) {
      expect(canTransitionOrder(from as never, to as never), `${from} → ${to}`).toBe(false);
    }
  });

  it('allows a return from every state where the customer has the goods', () => {
    expect(canTransitionOrder('shipped', 'returned')).toBe(true);
    expect(canTransitionOrder('out_for_delivery', 'returned')).toBe(true);
    expect(canTransitionOrder('delivered', 'returned')).toBe(true);

    // And not before they do. A "return" of something still on our shelf is a cancel.
    expect(canTransitionOrder('confirmed', 'returned')).toBe(false);
    expect(canTransitionOrder('packed', 'returned')).toBe(false);
  });
});
