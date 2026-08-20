import { describe, expect, it } from 'vitest';

import { summarise, type DoseCounts } from './adherence';

const FROM = new Date('2026-07-11T00:00:00Z');
const TO = new Date('2026-08-10T00:00:00Z');

function counts(overrides: Partial<DoseCounts> = {}): DoseCounts {
  return { pending: 0, taken: 0, skipped: 0, missed: 0, ...overrides };
}

function summary(over: Partial<DoseCounts>, days: string[] = [], yesterday = '2026-08-09') {
  return summarise({
    counts: counts(over),
    from: FROM,
    to: TO,
    perfectDaysDescending: days,
    yesterday,
  });
}

describe('adherencePercent', () => {
  it('is null when nothing has come due yet', () => {
    /*
      The judgement call this file exists for.

      Showing "0% adherence" to somebody who set up their first reminder an hour ago is a
      lie, and it is the kind that costs the number its credibility for good — once a
      patient has seen it be wrong they stop reading it. Null is the honest answer and the
      client renders "not enough yet".
    */
    expect(summary({}).adherencePercent).toBeNull();
    expect(summary({ pending: 6 }).adherencePercent).toBeNull();
  });

  it('excludes pending doses from the denominator', () => {
    // Two of two decided doses taken is 100%, whatever is still ahead today — otherwise
    // adherence would fall every time midnight created a fresh day of doses.
    expect(summary({ taken: 2, pending: 10 }).adherencePercent).toBe(100);
  });

  it('counts skipped and missed against the patient', () => {
    expect(summary({ taken: 2, skipped: 1, missed: 1 }).adherencePercent).toBe(50);
  });

  it('rounds to the nearest whole percent', () => {
    // 2/3 is 66.67 → 67.
    expect(summary({ taken: 2, missed: 1 }).adherencePercent).toBe(67);
    // 1/3 is 33.3 → 33.
    expect(summary({ taken: 1, missed: 2 }).adherencePercent).toBe(33);
  });

  it('passes the raw counts through untouched', () => {
    const result = summary({ taken: 3, skipped: 2, missed: 1, pending: 4 });

    expect(result).toMatchObject({ taken: 3, skipped: 2, missed: 1, pending: 4 });
    expect(result.from).toBe(FROM.toISOString());
    expect(result.to).toBe(TO.toISOString());
  });
});

describe('streakDays', () => {
  it('counts back from yesterday, not today', () => {
    /*
      Yesterday, because today is still in progress.

      A patient at 09:30 who has taken their morning dose and has an evening one
      outstanding has not broken anything, and a streak that resets at midnight and heals
      again at bedtime is a number nobody can trust.
    */
    const result = summary({ taken: 6 }, ['2026-08-09', '2026-08-08', '2026-08-07']);

    expect(result.streakDays).toBe(3);
  });

  it('is zero when yesterday was not perfect', () => {
    // Today being perfect so far does not start a streak.
    expect(summary({ taken: 2 }, ['2026-08-10', '2026-08-08']).streakDays).toBe(0);
  });

  it('stops at the first gap', () => {
    // The 7th is missing, so the streak is the 9th and the 8th only.
    const result = summary({ taken: 8 }, ['2026-08-09', '2026-08-08', '2026-08-06']);

    expect(result.streakDays).toBe(2);
  });

  it('crosses a month boundary', () => {
    const result = summarise({
      counts: counts({ taken: 4 }),
      from: FROM,
      to: TO,
      perfectDaysDescending: ['2026-08-01', '2026-07-31', '2026-07-30'],
      yesterday: '2026-08-01',
    });

    expect(result.streakDays).toBe(3);
  });

  it('is zero with no history at all', () => {
    expect(summary({}).streakDays).toBe(0);
  });
});
