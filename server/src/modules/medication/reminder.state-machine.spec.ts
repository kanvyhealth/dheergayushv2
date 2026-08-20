import { describe, expect, it } from 'vitest';
import { DOSE_STATUS_VALUES, REMINDER_STATUS_VALUES } from '@dheergayush/contracts';
import type { DoseStatus, ReminderStatus } from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import {
  assertDoseTransition,
  assertReminderTransition,
  canTransitionDose,
  canTransitionReminder,
  DOSE_TRANSITIONS,
  isAlreadySatisfied,
  MISSABLE_DOSE_STATUSES,
  REMINDER_TRANSITIONS,
  TERMINAL_REMINDER_STATUSES,
} from './reminder.state-machine';

/**
 * Every legal and illegal transition, both machines.
 *
 * The expectation tables below are written out by hand rather than derived from the
 * source, which is the whole point: a test that reads the same table it is checking
 * asserts only that the table equals itself. These are transcribed from the design, so a
 * change to the source has to be a deliberate change here too.
 */

const LEGAL_REMINDER: ReadonlyArray<[ReminderStatus, ReminderStatus]> = [
  ['active', 'paused'],
  ['active', 'completed'],
  ['active', 'cancelled'],
  ['paused', 'active'],
  ['paused', 'completed'],
  ['paused', 'cancelled'],
];

const LEGAL_DOSE: ReadonlyArray<[DoseStatus, DoseStatus]> = [
  ['pending', 'taken'],
  ['pending', 'skipped'],
  ['pending', 'missed'],
  ['missed', 'taken'],
  ['missed', 'skipped'],
];

function isLegal<T extends string>(table: ReadonlyArray<[T, T]>, from: T, to: T): boolean {
  return table.some(([a, b]) => a === from && b === to);
}

describe('the reminder state machine', () => {
  it('agrees with the expectation table on all sixteen pairs', () => {
    for (const from of REMINDER_STATUS_VALUES) {
      for (const to of REMINDER_STATUS_VALUES) {
        expect(canTransitionReminder(from, to), `${from} -> ${to}`).toBe(
          isLegal(LEGAL_REMINDER, from, to),
        );
      }
    }
  });

  it('throws INVALID_TRANSITION with both ends and the allowed moves', () => {
    for (const from of REMINDER_STATUS_VALUES) {
      for (const to of REMINDER_STATUS_VALUES) {
        if (isLegal(LEGAL_REMINDER, from, to)) {
          expect(() => assertReminderTransition(from, to), `${from} -> ${to}`).not.toThrow();
          continue;
        }

        let thrown: unknown;
        try {
          assertReminderTransition(from, to);
        } catch (error) {
          thrown = error;
        }

        expect(thrown, `${from} -> ${to} should throw`).toBeInstanceOf(AppException);
        const exception = thrown as AppException;
        expect(exception.code).toBe(ErrorCode.INVALID_TRANSITION);
        expect(exception.getStatus()).toBe(409);
        // The 409 names what *was* allowed, so a client can say something useful.
        expect(exception.details).toEqual({ from, to, allowed: REMINDER_TRANSITIONS[from] });
      }
    }
  });

  it('lets nothing out of a terminal status', () => {
    for (const status of TERMINAL_REMINDER_STATUSES) {
      expect(REMINDER_TRANSITIONS[status]).toEqual([]);
    }

    // And the classification matches the table, rather than being a second opinion.
    const empty = REMINDER_STATUS_VALUES.filter((s) => REMINDER_TRANSITIONS[s].length === 0);
    expect(empty.sort()).toEqual([...TERMINAL_REMINDER_STATUSES].sort());
  });

  it('never lists a status as a transition to itself', () => {
    // Self-transitions are handled by `isAlreadySatisfied`, not by the table. Both would
    // mean two answers to "is pausing a paused reminder an error".
    for (const status of REMINDER_STATUS_VALUES) {
      expect(REMINDER_TRANSITIONS[status]).not.toContain(status);
    }
  });
});

describe('the dose state machine', () => {
  it('agrees with the expectation table on all sixteen pairs', () => {
    for (const from of DOSE_STATUS_VALUES) {
      for (const to of DOSE_STATUS_VALUES) {
        expect(canTransitionDose(from, to), `${from} -> ${to}`).toBe(
          isLegal(LEGAL_DOSE, from, to),
        );
      }
    }
  });

  it('throws INVALID_TRANSITION with both ends and the allowed moves', () => {
    for (const from of DOSE_STATUS_VALUES) {
      for (const to of DOSE_STATUS_VALUES) {
        if (isLegal(LEGAL_DOSE, from, to)) continue;

        let thrown: unknown;
        try {
          assertDoseTransition(from, to);
        } catch (error) {
          thrown = error;
        }

        expect(thrown, `${from} -> ${to} should throw`).toBeInstanceOf(AppException);
        expect((thrown as AppException).details).toEqual({
          from,
          to,
          allowed: DOSE_TRANSITIONS[from],
        });
      }
    }
  });

  it('lets a missed dose be corrected but not a taken one', () => {
    // The back-fill: somebody who took their medicine and did not reach for their phone
    // should not be scored as though they had not.
    expect(canTransitionDose('missed', 'taken')).toBe(true);
    expect(canTransitionDose('missed', 'skipped')).toBe(true);

    // And the other direction stays shut — a correction after the fact is
    // indistinguishable from gaming the number.
    expect(canTransitionDose('taken', 'skipped')).toBe(false);
    expect(canTransitionDose('taken', 'missed')).toBe(false);
    expect(canTransitionDose('skipped', 'taken')).toBe(false);
  });

  /**
   * The drift guard for the sweeper's bulk update.
   *
   * `DoseSweeper.markMissed` is an `updateMany` whose filter *is* the transition guard —
   * calling `assertDoseTransition` per document would be thousands of round trips. That
   * shortcut is only safe while `pending` is the sole status from which `missed` is
   * legal. If somebody adds another, this fails and the query has to be revisited.
   */
  it('keeps the miss-pass filter and the table in agreement', () => {
    expect(MISSABLE_DOSE_STATUSES).toEqual(['pending']);
  });
});

describe('isAlreadySatisfied', () => {
  it('is true only for the status something is already in', () => {
    expect(isAlreadySatisfied('paused', 'paused')).toBe(true);
    expect(isAlreadySatisfied('paused', 'active')).toBe(false);
    expect(isAlreadySatisfied('taken', 'taken')).toBe(true);
  });
});
