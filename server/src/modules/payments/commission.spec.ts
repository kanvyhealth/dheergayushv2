import { describe, expect, it } from 'vitest';

import { BPS_DENOMINATOR, bpsToPercentLabel, splitFee, sumSplits } from './commission';

/**
 * The consultation revenue split.
 *
 * The headline case is the business rule as it was stated: ₹500 at 15% is ₹75 to the
 * platform and ₹425 to the practitioner. Everything after it exists because the
 * headline case is the one that is obviously right, and the ones that are not obvious
 * are where money goes missing.
 */

describe('splitFee — the stated business rule', () => {
  it('splits ₹500 at 15% into ₹75 and ₹425', () => {
    expect(splitFee(50_000, 1_500)).toEqual({
      gross: 50_000,
      commission: 7_500,
      net: 42_500,
      commissionBps: 1_500,
    });
  });

  it('is not hardcoded to ₹500', () => {
    // Any fee, same rule. A doctor charging ₹1,200 keeps ₹1,020.
    expect(splitFee(120_000, 1_500).net).toBe(102_000);
    expect(splitFee(29_900, 1_500)).toMatchObject({ commission: 4_485, net: 25_415 });
    expect(splitFee(79_900, 1_500)).toMatchObject({ commission: 11_985, net: 67_915 });
  });

  it('reads the rate from its argument, not a constant', () => {
    // The whole reason the rate lives in `settings`: it moves without a deploy, and
    // 12.5% is expressible because the unit is basis points rather than whole percent.
    expect(splitFee(50_000, 1_250)).toMatchObject({ commission: 6_250, net: 43_750 });
    expect(splitFee(50_000, 2_000)).toMatchObject({ commission: 10_000, net: 40_000 });
  });
});

describe('splitFee — the properties that must hold for every input', () => {
  const amounts = [0, 1, 7, 99, 333, 1_001, 29_900, 50_000, 123_457, 9_999_999];
  const rates = [0, 1, 250, 1_500, 3_333, 9_999, BPS_DENOMINATOR];

  it('never loses a paisa: commission + net === gross', () => {
    // The property that matters most. Computing `net` with a second multiplication
    // instead of by subtraction is exactly how a rounding gap appears, and a gap in a
    // money split is money that belongs to nobody.
    for (const gross of amounts) {
      for (const bps of rates) {
        const split = splitFee(gross, bps);
        expect(split.commission + split.net).toBe(gross);
      }
    }
  });

  it('stays integer paise throughout (rule 5)', () => {
    for (const gross of amounts) {
      for (const bps of rates) {
        const split = splitFee(gross, bps);
        expect(Number.isInteger(split.commission)).toBe(true);
        expect(Number.isInteger(split.net)).toBe(true);
      }
    }
  });

  it('never produces a negative share', () => {
    for (const gross of amounts) {
      for (const bps of rates) {
        const split = splitFee(gross, bps);
        expect(split.commission).toBeGreaterThanOrEqual(0);
        expect(split.net).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('rounds in the practitioner’s favour', () => {
    // ₹3.33 at 15% is 49.95 paise of commission. Floor gives the platform 49 and the
    // doctor 284, not 50 and 283. At most one paisa per consultation, and it points
    // this way on purpose — the party setting the rate does not also take the rounding.
    const split = splitFee(333, 1_500);

    expect(split.commission).toBe(49);
    expect(split.net).toBe(284);
    expect(split.commission).toBeLessThanOrEqual(Math.round((333 * 1_500) / BPS_DENOMINATOR));
  });
});

describe('splitFee — the boundaries', () => {
  it('takes nothing at 0 bps', () => {
    expect(splitFee(50_000, 0)).toMatchObject({ commission: 0, net: 50_000 });
  });

  it('takes everything at 10000 bps', () => {
    expect(splitFee(50_000, BPS_DENOMINATOR)).toMatchObject({ commission: 50_000, net: 0 });
  });

  it('splits a zero fee into nothing', () => {
    // A free follow-up never reaches here — it has no settlement at all — but a zero
    // fee must not throw if one ever does.
    expect(splitFee(0, 1_500)).toMatchObject({ gross: 0, commission: 0, net: 0 });
  });

  it('splits a single paisa without inventing one', () => {
    expect(splitFee(1, 1_500)).toMatchObject({ commission: 0, net: 1 });
  });

  it('refuses a fee that is not whole paise', () => {
    expect(() => splitFee(499.5, 1_500)).toThrow(RangeError);
    expect(() => splitFee(-1, 1_500)).toThrow(RangeError);
  });

  it('refuses a rate outside 0–10000 bps', () => {
    expect(() => splitFee(50_000, -1)).toThrow(RangeError);
    expect(() => splitFee(50_000, 10_001)).toThrow(RangeError);
    expect(() => splitFee(50_000, 15.5)).toThrow(RangeError);
  });
});

describe('sumSplits', () => {
  it('adds the rounded lines, not the rate applied to the total', () => {
    // Three ₹3.33 consultations: each rounds to 49 paise of commission, so the batch
    // is 147 — not floor(999 × 0.15) = 149. A payout has to reconcile line by line
    // against the consultations it covers.
    const lines = [splitFee(333, 1_500), splitFee(333, 1_500), splitFee(333, 1_500)];

    expect(sumSplits(lines)).toEqual({ gross: 999, commission: 147, net: 852 });
    expect(sumSplits(lines).commission).not.toBe(
      Math.floor((999 * 1_500) / BPS_DENOMINATOR),
    );
  });

  it('still loses nothing across a batch', () => {
    const lines = [50_000, 29_900, 79_900, 333, 1].map((gross) => splitFee(gross, 1_500));
    const total = sumSplits(lines);

    expect(total.commission + total.net).toBe(total.gross);
  });

  it('sums an empty batch to zero', () => {
    expect(sumSplits([])).toEqual({ gross: 0, commission: 0, net: 0 });
  });

  it('handles a batch whose lines were settled at different rates', () => {
    // A rate change mid-period. Each consultation carries the rate it completed at,
    // which is the whole reason the snapshot exists.
    const lines = [splitFee(50_000, 1_500), splitFee(50_000, 2_000)];

    expect(sumSplits(lines)).toEqual({ gross: 100_000, commission: 17_500, net: 82_500 });
  });
});

describe('bpsToPercentLabel', () => {
  it.each([
    [1_500, '15'],
    [1_250, '12.5'],
    [0, '0'],
    [10_000, '100'],
    [1, '0.01'],
  ])('%i bps reads as %s%%', (bps, expected) => {
    expect(bpsToPercentLabel(bps)).toBe(expected);
  });
});
