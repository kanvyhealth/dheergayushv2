/**
 * The platform's cut of a consultation fee.
 *
 * One function, one file, no callers doing the arithmetic themselves. Every figure a
 * doctor sees on their earnings screen, every line on an admin payout, and every total
 * on a payout batch comes through here — so there is exactly one answer to "what is
 * 15% of ₹500", and it cannot drift between the dashboard and the money that is
 * actually transferred.
 *
 * **Server-side only, deliberately.** `agoraUid` is shared with Dart because both
 * clients must *derive* the same value independently; this is the opposite case — the
 * API computes the split and puts the resulting integers on the wire, so Flutter
 * displays them and never recomputes. A second implementation in another language
 * would be a second opportunity to round differently.
 */

/** Basis points in 100%. 1500 bps = 15%. */
export const BPS_DENOMINATOR = 10_000;

export interface FeeSplit {
  /** What the patient paid, in paise. */
  gross: number;
  /** The platform's share, in paise. */
  commission: number;
  /** The practitioner's share, in paise. `gross - commission`, always. */
  net: number;
  /** The rate this split was computed at, carried so a caller can show it. */
  commissionBps: number;
}

/**
 * Splits a gross fee into the platform's share and the practitioner's.
 *
 * Integer paise throughout (CLAUDE.md rule 5). Two properties hold for every input,
 * and both are asserted in the spec:
 *
 * 1. **`commission + net === gross`, exactly.** Computing each side independently is
 *    how a rounding gap appears, and a gap in a money split is money that belongs to
 *    nobody. `net` is therefore derived by subtraction rather than by a second
 *    multiplication.
 * 2. **The rounding goes to the doctor.** `Math.floor` on the commission means a
 *    fraction of a paisa is never taken from the practitioner. It is at most one
 *    paisa per consultation, and it points that way on purpose: the platform setting
 *    the rate should not also collect the rounding.
 */
export function splitFee(grossPaise: number, commissionBps: number): FeeSplit {
  if (!Number.isInteger(grossPaise) || grossPaise < 0) {
    throw new RangeError(`A gross fee must be a whole number of paise, got ${grossPaise}`);
  }

  if (
    !Number.isInteger(commissionBps) ||
    commissionBps < 0 ||
    commissionBps > BPS_DENOMINATOR
  ) {
    throw new RangeError(`A commission rate must be 0–${BPS_DENOMINATOR} bps, got ${commissionBps}`);
  }

  const commission = Math.floor((grossPaise * commissionBps) / BPS_DENOMINATOR);

  return {
    gross: grossPaise,
    commission,
    net: grossPaise - commission,
    commissionBps,
  };
}

/**
 * Sums many splits into one.
 *
 * Used for a payout batch and for the earnings headline. It adds the **already-rounded
 * per-consultation figures** rather than applying the rate to the summed gross, and
 * the difference is not cosmetic: a doctor's payout has to reconcile line by line
 * against the consultations it covers, and a total computed a different way from its
 * own lines is a total nobody can explain.
 */
export function sumSplits(splits: readonly FeeSplit[]): {
  gross: number;
  commission: number;
  net: number;
} {
  return splits.reduce(
    (total, split) => ({
      gross: total.gross + split.gross,
      commission: total.commission + split.commission,
      net: total.net + split.net,
    }),
    { gross: 0, commission: 0, net: 0 },
  );
}

/** Basis points as a human percentage string: 1500 → "15", 1250 → "12.5". */
export function bpsToPercentLabel(bps: number): string {
  const percent = bps / 100;
  return Number.isInteger(percent) ? String(percent) : percent.toFixed(2).replace(/0+$/, '');
}
