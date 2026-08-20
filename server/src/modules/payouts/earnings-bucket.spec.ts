import { describe, expect, it } from 'vitest';
import type { EarningsLine } from '@dheergayush/contracts';

import { bucket } from './earnings.service';

/**
 * The earnings chart's x-axis.
 *
 * These pin one property above all: **a window's quiet days are part of its shape.**
 * The first version of `bucket()` returned only days that earned, which drew four
 * consultations on a single afternoon as one bar filling a thirty-day chart. The numbers
 * beside it were right, which is what made it convincing.
 */

function line(at: string, net: number): EarningsLine {
  const gross = Math.round(net / 0.85);

  return {
    consultationId: at,
    at,
    gross,
    commission: gross - net,
    net,
    commissionBps: 1500,
    payoutStatus: 'unpaid',
  };
}

/** IST midday, so no assertion here is secretly about the +05:30 boundary. */
function ist(day: string): string {
  return `${day}T06:30:00.000Z`;
}

describe('bucket', () => {
  it('emits a bucket for every day in the window, earning or not', () => {
    const buckets = bucket([line(ist('2026-08-14'), 42_415)], {
      from: new Date('2026-08-10T00:00:00.000Z'),
      // 17:30 IST on the 16th — deliberately not 18:30Z, which is already the 17th in
      // Kolkata and would correctly produce one more bucket.
      to: new Date('2026-08-16T12:00:00.000Z'),
    });

    expect(buckets.map((entry) => entry.label)).toEqual([
      '2026-08-10',
      '2026-08-11',
      '2026-08-12',
      '2026-08-13',
      '2026-08-14',
      '2026-08-15',
      '2026-08-16',
    ]);
  });

  it('leaves the quiet days at zero rather than borrowing from the busy one', () => {
    const buckets = bucket([line(ist('2026-08-14'), 42_415)], {
      from: new Date('2026-08-12T00:00:00.000Z'),
      to: new Date('2026-08-15T00:00:00.000Z'),
    });

    const quiet = buckets.filter((entry) => entry.label !== '2026-08-14');

    expect(quiet.every((entry) => entry.net === 0 && entry.consultations === 0)).toBe(true);
    expect(buckets.find((entry) => entry.label === '2026-08-14')).toMatchObject({
      net: 42_415,
      consultations: 1,
    });
  });

  it('sums several consultations landing on the same day', () => {
    const buckets = bucket(
      [
        line('2026-08-14T05:00:00.000Z', 42_415),
        line('2026-08-14T09:00:00.000Z', 42_415),
        // 21:00 UTC is 02:30 IST the *next* day. If this lands on the 14th, the
        // bucketer is using the server's clock instead of Asia/Kolkata.
        line('2026-08-14T21:00:00.000Z', 42_415),
      ],
      { from: new Date('2026-08-14T00:00:00.000Z'), to: new Date('2026-08-15T23:00:00.000Z') },
    );

    expect(buckets.find((entry) => entry.label === '2026-08-14')).toMatchObject({
      net: 84_830,
      consultations: 2,
    });
    expect(buckets.find((entry) => entry.label === '2026-08-15')).toMatchObject({
      net: 42_415,
      consultations: 1,
    });
  });

  it('switches to months once the window passes about two of them', () => {
    const buckets = bucket([line(ist('2026-07-14'), 42_415)], {
      from: new Date('2026-05-01T00:00:00.000Z'),
      to: new Date('2026-08-16T00:00:00.000Z'),
    });

    expect(buckets.map((entry) => entry.label)).toEqual([
      '2026-05',
      '2026-06',
      '2026-07',
      '2026-08',
    ]);
    expect(buckets.find((entry) => entry.label === '2026-07')?.net).toBe(42_415);
  });

  it('includes the final day when the window ends part-way through it', () => {
    // 7 days and 4 hours: the whole-day walk stops on the 15th, and the closing push
    // is the only thing that puts today on the chart.
    const buckets = bucket([], {
      from: new Date('2026-08-09T20:00:00.000Z'),
      to: new Date('2026-08-16T00:00:00.000Z'),
    });

    expect(buckets.at(-1)?.label).toBe('2026-08-16');
  });

  it('refuses to build an unbounded number of buckets for an absurd window', () => {
    const buckets = bucket([], {
      from: new Date('1900-01-01T00:00:00.000Z'),
      to: new Date('2026-08-16T00:00:00.000Z'),
    });

    expect(buckets.length).toBeLessThanOrEqual(400);
  });

  it('keeps a line whose day falls outside the filled window rather than dropping it', () => {
    // Should not happen — lines come from a query over the same window — but silently
    // losing money from a report is the worst available failure.
    const buckets = bucket([line(ist('2026-08-20'), 42_415)], {
      from: new Date('2026-08-10T00:00:00.000Z'),
      to: new Date('2026-08-12T00:00:00.000Z'),
    });

    expect(buckets.find((entry) => entry.label === '2026-08-20')?.net).toBe(42_415);
  });
});
