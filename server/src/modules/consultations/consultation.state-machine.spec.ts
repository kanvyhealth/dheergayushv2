import { describe, expect, it } from 'vitest';
import { CONSULTATION_STATUS_VALUES, ConsultationStatus } from '@dheergayush/contracts';

import { AppException } from '../../common/errors';
import {
  REFUNDABLE_STATUSES,
  TERMINAL_STATUSES,
  TRANSITIONS,
  assertTransition,
  canTransition,
  isAlreadySatisfied,
  isTerminal,
} from './consultation.state-machine';

/**
 * Every legal transition succeeds and **every illegal one throws**.
 *
 * CLAUDE.md puts this first in the list of tests to prioritise, and the reason is
 * historical: v1 had no notion of an illegal transition, so a call could be `completed`
 * in one collection and `ringing` in another and nobody could say which was true.
 *
 * The suite is exhaustive rather than sampled — 11 statuses squared is 121 pairs, all of
 * them checked — because the interesting ones are exactly the pairs nobody would think
 * to write by hand. `refunded → ringing` is not a transition anybody would test for
 * deliberately, and it is precisely the sort of thing a careless `$set` introduces.
 */

/** The diagram in `docs/data-model.md`, written out independently of the source. */
const EXPECTED: Record<ConsultationStatus, ConsultationStatus[]> = {
  created: ['awaiting_payment', 'ringing', 'cancelled'],
  awaiting_payment: ['ringing', 'cancelled', 'failed'],
  ringing: ['accepted', 'rejected', 'timeout', 'cancelled', 'failed'],
  accepted: ['in_call', 'failed', 'cancelled'],
  in_call: ['completed', 'failed'],
  completed: [],
  rejected: ['refunded'],
  timeout: ['refunded'],
  cancelled: ['refunded'],
  failed: ['refunded'],
  refunded: [],
};

const ALL = CONSULTATION_STATUS_VALUES;

describe('the transition table matches the documented diagram', () => {
  it('covers every status exactly once', () => {
    expect(Object.keys(TRANSITIONS).sort()).toEqual([...ALL].sort());
  });

  for (const status of ALL) {
    it(`${status} allows exactly ${EXPECTED[status].join(', ') || '(nothing)'}`, () => {
      expect([...TRANSITIONS[status]].sort()).toEqual([...EXPECTED[status]].sort());
    });
  }
});

describe('every one of the 121 status pairs', () => {
  for (const from of ALL) {
    for (const to of ALL) {
      const legal = EXPECTED[from].includes(to);

      it(`${from} → ${to} is ${legal ? 'legal' : 'illegal'}`, () => {
        expect(canTransition(from, to)).toBe(legal);

        if (legal) {
          expect(() => assertTransition(from, to)).not.toThrow();
        } else {
          // Throws. Not a warning, not a no-op — the two failure modes that let v1's
          // state drift go unnoticed for months.
          expect(() => assertTransition(from, to)).toThrow(AppException);
        }
      });
    }
  }
});

describe('the shape of the machine', () => {
  it('has no self-transitions', () => {
    // A status moving to itself would make `isAlreadySatisfied` and `assertTransition`
    // disagree about what an idempotent retry means.
    for (const status of ALL) {
      expect(TRANSITIONS[status]).not.toContain(status);
    }
  });

  it('every status except `created` is reachable', () => {
    const reachable = new Set<ConsultationStatus>(['created']);
    let grew = true;

    while (grew) {
      grew = false;
      for (const from of [...reachable]) {
        for (const to of TRANSITIONS[from]) {
          if (!reachable.has(to)) {
            reachable.add(to);
            grew = true;
          }
        }
      }
    }

    // A status in the contract that nothing can reach is either a dead enum member or
    // a missing edge, and both are worth knowing about.
    expect([...reachable].sort()).toEqual([...ALL].sort());
  });

  it('terminal statuses have no way out, and only those', () => {
    for (const status of ALL) {
      const stuck = TRANSITIONS[status].length === 0;
      expect(stuck).toBe(TERMINAL_STATUSES.includes(status));
      expect(isTerminal(status)).toBe(stuck);
    }
  });

  it('every refundable status leads to `refunded`, and nothing else does', () => {
    for (const status of ALL) {
      const leadsToRefund = TRANSITIONS[status].includes('refunded');
      expect(leadsToRefund).toBe(REFUNDABLE_STATUSES.includes(status));
    }
  });

  it('a completed consultation is immutable', () => {
    // It is a clinical record from that point on. Nothing rewrites it — not a refund,
    // not a retry, not an admin.
    expect(TRANSITIONS.completed).toEqual([]);
  });

  it('`completed` is not refundable', () => {
    // Deliberate. A consultation that actually happened is not refunded by the state
    // machine; a goodwill refund is an admin action against the payment, which leaves
    // an audit trail naming a human.
    expect(REFUNDABLE_STATUSES).not.toContain('completed');
  });

  it('the only route to `ringing` from payment is through `awaiting_payment`', () => {
    // Which is the only place a verified webhook writes (rule 4). If a second edge into
    // `ringing` ever appears, there is a second way to start a call without paying.
    const routes = ALL.filter((status) => TRANSITIONS[status].includes('ringing'));
    expect([...routes].sort()).toEqual(['awaiting_payment', 'created']);
  });

  it('`created → ringing` exists only for free follow-ups', () => {
    // A free follow-up has no payment to wait for. The service is what enforces that
    // this edge is taken only when `type === 'follow_up'`; the machine just permits it.
    expect(TRANSITIONS.created).toContain('ringing');
  });
});

describe('the error a bad transition raises', () => {
  it('names both ends and what was allowed', () => {
    try {
      assertTransition('completed', 'ringing');
      expect.unreachable('should have thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(AppException);
      const failure = error as AppException;

      expect(failure.code).toBe('INVALID_TRANSITION');
      expect(failure.getStatus()).toBe(409);
      // A 409 that says only "invalid state" costs whoever reads the log a database
      // query to find out what the state actually was.
      expect(failure.details).toEqual({ from: 'completed', to: 'ringing', allowed: [] });
    }
  });
});

describe('idempotent retries', () => {
  it('a status is already satisfied by itself', () => {
    for (const status of ALL) {
      expect(isAlreadySatisfied(status, status)).toBe(true);
    }
  });

  it('is not the same as permitting the transition', () => {
    // `accept` on an already-accepted consultation is a no-op that returns the same
    // result. `accept` on a completed one is still an error — the two mean different
    // things and conflating them would let a retry resurrect a finished call.
    expect(isAlreadySatisfied('accepted', 'accepted')).toBe(true);
    expect(canTransition('accepted', 'accepted')).toBe(false);

    expect(isAlreadySatisfied('completed', 'accepted')).toBe(false);
    expect(canTransition('completed', 'accepted')).toBe(false);
  });
});
