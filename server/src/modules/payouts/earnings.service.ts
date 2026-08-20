import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type {
  EarningsBucket,
  EarningsLine,
  EarningsPayoutStatus,
  EarningsReport,
  EarningsSummary,
} from '@dheergayush/contracts';

import { Consultation } from '../consultations/consultation.schema';
import { Refund } from '../payments/refund.schema';
import { UsersService } from '../users/users.service';
import { splitFee, sumSplits, type FeeSplit } from '../payments/commission';
import { DoctorPayout } from './doctor-payout.schema';

/** One earning consultation, before it is dressed up as a DTO. */
export interface EarningRow {
  consultationId: Types.ObjectId;
  doctorId: Types.ObjectId;
  patientId: Types.ObjectId;
  at: Date;
  split: FeeSplit;
}

export interface EarningsWindow {
  from: Date;
  to: Date;
}

/**
 * What a practitioner has earned, and how much of it has been paid.
 *
 * **Every figure here is derived.** There is no `earnings` collection and no running
 * total anywhere — the numbers are computed from the consultations that produced them
 * on every read, exactly as `adherence` is computed rather than stored, and for the
 * same reason: a stored total needs invalidating whenever anything behind it changes,
 * and a total that has silently drifted cannot be detected, only recomputed.
 *
 * The single fact that *is* stored is the commission rate, stamped onto
 * `consultations.settlement` at completion. That one cannot be derived later, because
 * the rate it was settled at is not the rate in force today.
 *
 * ## What earns
 *
 * A consultation earns exactly when all four hold:
 *
 * 1. `status === 'completed'` — nothing else did what the patient paid for;
 * 2. `settlement != null` — set only for paid consultations with a non-zero fee, so
 *    free follow-ups are excluded by construction rather than by a filter somebody
 *    can forget to write;
 * 3. it falls inside the window, by `timestamps.endedAt`;
 * 4. **no refund exists against its payment.**
 *
 * The fourth is a `$lookup` on `refunds.paymentId` rather than a check on
 * `consultation.refundId`, and the difference is money. `POST /admin/refunds` takes
 * `{ paymentId, amount, reason }` and never links a consultation, so an admin
 * refunding a *completed* consultation by hand leaves `consultation.refundId` null.
 * Filtering on that field would keep paying the practitioner for a consultation the
 * patient had already been refunded for, and nothing would ever surface it.
 *
 * ## Why the models are injected directly
 *
 * `Consultation`, `Refund` and `DoctorPayout` are read here for **aggregation only** —
 * no transitions, no writes. That is the same exception `AdminModule` already documents
 * for the funnel and the per-doctor charts: `ConsultationsService` owns every state
 * change, and routing a reporting `$group` through it would mean adding an aggregation
 * method there for every figure this screen grows.
 */
@Injectable()
export class EarningsService {
  constructor(
    @InjectModel(Consultation.name) private readonly consultations: Model<Consultation>,
    @InjectModel(Refund.name) private readonly refunds: Model<Refund>,
    @InjectModel(DoctorPayout.name) private readonly payouts: Model<DoctorPayout>,
    private readonly users: UsersService,
  ) {}

  // ------------------------------------------------------------------ rows --

  /**
   * Every earning consultation for a doctor in a window, newest first.
   *
   * The building block for the dashboard, the earnings report and a payout batch —
   * one definition of "what earns", so a payout can never cover a consultation the
   * earnings screen did not show, or miss one it did.
   */
  async earningRows(
    doctorId: Types.ObjectId,
    window: EarningsWindow,
  ): Promise<EarningRow[]> {
    return this.queryEarningRows(window, doctorId);
  }

  /**
   * The same rows for **every** practitioner, in one query.
   *
   * The admin payout summary needs a figure per doctor, and asking per doctor would be
   * two queries each — fine for the three in the seed and a thousand round trips on a
   * real roster. Grouping happens in `PayoutsService`, in JavaScript, so the commission
   * arithmetic stays in `splitFee` and nowhere else. Re-expressing that `floor` in
   * aggregation syntax would be a second implementation of the one calculation this
   * platform cannot afford to have two of.
   */
  async allEarningRows(window: EarningsWindow): Promise<EarningRow[]> {
    return this.queryEarningRows(window);
  }

  private async queryEarningRows(
    window: EarningsWindow,
    doctorId?: Types.ObjectId,
  ): Promise<EarningRow[]> {
    const rows = await this.consultations.aggregate<{
      _id: Types.ObjectId;
      doctorId: Types.ObjectId;
      patientId: Types.ObjectId;
      endedAt: Date;
      fee: number;
      commissionBps: number;
    }>([
      {
        $match: {
          ...(doctorId ? { doctorId } : {}),
          status: 'completed',
          settlement: { $ne: null },
          'timestamps.endedAt': { $gte: window.from, $lte: window.to },
        },
      },
      {
        // The refund exclusion. See the class comment — this is deliberately keyed on
        // the payment rather than on `consultation.refundId`.
        $lookup: {
          from: this.refunds.collection.name,
          localField: 'paymentId',
          foreignField: 'paymentId',
          as: 'refundRows',
        },
      },
      /*
        Any refund at all disqualifies, including one still `pending`.

        A pending refund is money the platform has decided to return; paying the
        practitioner for it and clawing back later is worse for everybody than paying
        in the next batch once it settles. A refund that ultimately fails leaves the
        row visible to an operator, which is the point of leaving failures `pending`.
      */
      { $match: { refundRows: { $size: 0 } } },
      { $sort: { 'timestamps.endedAt': -1 } },
      {
        $project: {
          _id: 1,
          doctorId: 1,
          patientId: 1,
          endedAt: '$timestamps.endedAt',
          fee: '$snapshot.fee',
          commissionBps: '$settlement.commissionBps',
        },
      },
    ]);

    return rows.map((row) => ({
      consultationId: row._id,
      doctorId: row.doctorId,
      patientId: row.patientId,
      at: row.endedAt,
      // The arithmetic, in the one place it lives. The pipeline above deliberately
      // returns the raw fee and rate rather than computing a split in aggregation
      // syntax — that would be a second implementation of `splitFee`, free to drift.
      split: splitFee(row.fee, row.commissionBps),
    }));
  }

  /**
   * Free follow-ups completed in the window.
   *
   * Counted, never valued. They earn nothing by design, and a practitioner looking at
   * "8 consultations, ₹3,400" needs to know whether the two free ones are inside that
   * 8 — otherwise the average per consultation looks like a pay cut they did not take.
   */
  async freeFollowUpCount(
    doctorId: Types.ObjectId,
    window: EarningsWindow,
  ): Promise<number> {
    return this.consultations.countDocuments({
      doctorId,
      status: 'completed',
      settlement: null,
      'timestamps.endedAt': { $gte: window.from, $lte: window.to },
    });
  }

  // -------------------------------------------------------------- payout state --

  /**
   * Which payout, if any, each consultation belongs to.
   *
   * `voidedConsultationIds` is not searched: a cancelled batch has released its
   * consultations and they are unpaid again, which is the whole reason the ids move.
   */
  async payoutStateFor(
    consultationIds: Types.ObjectId[],
  ): Promise<Map<string, { payoutId: string; status: EarningsPayoutStatus }>> {
    if (consultationIds.length === 0) return new Map();

    const rows = await this.payouts
      .find(
        { consultationIds: { $in: consultationIds } },
        { consultationIds: 1, status: 1 },
      )
      .lean();

    const state = new Map<string, { payoutId: string; status: EarningsPayoutStatus }>();

    for (const row of rows) {
      for (const id of row.consultationIds) {
        state.set(id.toString(), {
          payoutId: row._id.toString(),
          status: row.status as EarningsPayoutStatus,
        });
      }
    }

    return state;
  }

  // ------------------------------------------------------------------ report --

  /** The practitioner's earnings screen. */
  async report(doctorId: Types.ObjectId, window: EarningsWindow): Promise<EarningsReport> {
    const [rows, freeFollowUps] = await Promise.all([
      this.earningRows(doctorId, window),
      this.freeFollowUpCount(doctorId, window),
    ]);

    const [payoutState, names] = await Promise.all([
      this.payoutStateFor(rows.map((row) => row.consultationId)),
      this.users.namesFor(rows.map((row) => row.patientId)),
    ]);

    const lines: EarningsLine[] = rows.map((row) => {
      const state = payoutState.get(row.consultationId.toString());

      return {
        consultationId: row.consultationId.toString(),
        at: row.at.toISOString(),
        patientName: names.get(row.patientId.toString()) ?? '',
        gross: row.split.gross,
        commission: row.split.commission,
        net: row.split.net,
        commissionBps: row.split.commissionBps,
        payoutStatus: state?.status ?? 'unpaid',
        ...(state ? { payoutId: state.payoutId } : {}),
      };
    });

    return {
      from: window.from.toISOString(),
      to: window.to.toISOString(),
      summary: summarise(lines, freeFollowUps),
      buckets: bucket(lines, window),
      lines,
    };
  }

  /** Totals only, for the dashboard tiles. */
  async totals(
    doctorId: Types.ObjectId,
    window: EarningsWindow,
  ): Promise<{ gross: number; commission: number; net: number; count: number }> {
    const rows = await this.earningRows(doctorId, window);
    const total = sumSplits(rows.map((row) => row.split));

    return { ...total, count: rows.length };
  }

  /**
   * Net earned but not yet transferred, and net already transferred.
   *
   * Over all time, not a window — a pending balance that only counted this month would
   * quietly drop anything an admin had not batched by the 1st.
   */
  async balances(doctorId: Types.ObjectId): Promise<{ pending: number; paid: number }> {
    const rows = await this.earningRows(doctorId, { from: new Date(0), to: new Date() });
    const state = await this.payoutStateFor(rows.map((row) => row.consultationId));

    let pending = 0;
    let paid = 0;

    for (const row of rows) {
      const status = state.get(row.consultationId.toString())?.status ?? 'unpaid';

      // `cancelled` counts as pending: the batch was voided, so the money is owed
      // again. That is why a cancelled payout releases its consultation ids.
      if (status === 'paid') paid += row.split.net;
      else pending += row.split.net;
    }

    return { pending, paid };
  }
}

// ------------------------------------------------------------------ helpers --

export function summarise(
  lines: readonly EarningsLine[],
  freeFollowUps: number,
): EarningsSummary {
  let gross = 0;
  let commission = 0;
  let net = 0;
  let pendingPayout = 0;
  let paidOut = 0;

  for (const line of lines) {
    gross += line.gross;
    commission += line.commission;
    net += line.net;

    if (line.payoutStatus === 'paid') paidOut += line.net;
    else pendingPayout += line.net;
  }

  return {
    consultations: lines.length,
    freeFollowUps,
    gross,
    commission,
    net,
    pendingPayout,
    paidOut,
  };
}

/**
 * A ceiling on zero-filling, so an absurd `from` cannot make the API build a million
 * empty buckets. Daily windows are capped at 62 by the month switch below, so this only
 * ever bites on a monthly window measured in centuries.
 */
const MAX_BUCKETS = 400;

/**
 * Buckets the lines by day, or by month once the window is longer than about two
 * months.
 *
 * Chosen by window length rather than offered as an option: a year of daily bars is
 * unreadable and a week of monthly ones is a single bar, and neither is a decision
 * worth asking a practitioner to make about their own earnings.
 *
 * **Quiet days are emitted as zeroes rather than skipped.** Returning only the days that
 * earned something turns the x-axis into a list of paydays: four consultations on one
 * afternoon rendered as a single bar filling a "last 30 days" chart, which reads as a
 * flat, uniformly busy month. Caught in browser QA. A time series has to show the time.
 */
export function bucket(
  lines: readonly EarningsLine[],
  window: EarningsWindow,
): EarningsBucket[] {
  const days = Math.ceil((window.to.getTime() - window.from.getTime()) / 86_400_000);
  const byMonth = days > 62;

  const blank = (label: string): EarningsBucket => ({
    label,
    gross: 0,
    commission: 0,
    net: 0,
    consultations: 0,
  });

  const buckets = new Map<string, EarningsBucket>();
  for (const label of labelsIn(window, byMonth)) buckets.set(label, blank(label));

  for (const line of lines) {
    // Asia/Kolkata, like every other calendar boundary in the platform. A day that
    // rolls over at 05:30 local is a day nobody recognises.
    const label = istLabel(new Date(line.at), byMonth);

    const existing = buckets.get(label) ?? blank(label);

    existing.gross += line.gross;
    existing.commission += line.commission;
    existing.net += line.net;
    existing.consultations += 1;

    buckets.set(label, existing);
  }

  return [...buckets.values()].sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * Every bucket label the window covers, in order, whether or not anything happened in
 * it.
 *
 * Walks in whole days because IST has no daylight saving — one 24-hour step always lands
 * on the next calendar day at the same wall-clock time, so no label is skipped or
 * doubled. Months fall out of the same walk by deduplication.
 */
function labelsIn(window: EarningsWindow, byMonth: boolean): string[] {
  const labels: string[] = [];
  const seen = new Set<string>();
  const end = window.to.getTime();

  const push = (label: string): void => {
    if (seen.has(label) || labels.length >= MAX_BUCKETS) return;
    seen.add(label);
    labels.push(label);
  };

  for (let at = window.from.getTime(); at <= end; at += 86_400_000) {
    if (labels.length >= MAX_BUCKETS) break;
    push(istLabel(new Date(at), byMonth));
  }

  // The walk steps in whole days, so a window ending less than a day after the last step
  // stops one label short — a "last 7 days" chart missing today.
  push(istLabel(window.to, byMonth));

  return labels;
}

/**
 * Built once. Constructing an `Intl.DateTimeFormat` is the expensive half of formatting
 * one, and this is called per line *and* per day of the window — a wide range was
 * spending most of a second building the same formatter thousands of times.
 */
const IST_PARTS = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** `YYYY-MM-DD` or `YYYY-MM` in Asia/Kolkata. */
function istLabel(at: Date, monthOnly: boolean): string {
  const parts = IST_PARTS.formatToParts(at);

  const read = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? '';

  return monthOnly
    ? `${read('year')}-${read('month')}`
    : `${read('year')}-${read('month')}-${read('day')}`;
}
