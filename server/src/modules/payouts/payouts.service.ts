import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
import { PinoLogger } from 'nestjs-pino';
import type {
  CreatePayoutRequest,
  DoctorPayout as DoctorPayoutDto,
  DoctorPayoutList,
  PayoutStatus,
  PayoutSummary,
  PayoutSummaryRow,
  UpdatePayoutRequest,
} from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { AuditService } from '../audit/audit.module';
import { DoctorsService } from '../doctors/doctors.service';
import { sumSplits } from '../payments/commission';
import { DoctorPayout, type DoctorPayoutDocument } from './doctor-payout.schema';
import { EarningsService } from './earnings.service';

/**
 * Legal moves for a payout batch.
 *
 * A table rather than a chain of `if`s, and terminal states with nowhere to go. This
 * mirrors how consultations and orders are handled — the platform has been bitten
 * before by state that could be moved anywhere by anyone, and money is the last place
 * to relax that.
 *
 * `paid → cancelled` is **not** here. Once the money has left the company's account,
 * cancelling the record would be a lie about a transfer that happened; the correction
 * for a mistaken payment is a note and a subsequent adjustment, not a rewrite.
 */
const PAYOUT_TRANSITIONS: Readonly<Record<PayoutStatus, readonly PayoutStatus[]>> = {
  pending: ['processing', 'paid', 'cancelled'],
  processing: ['paid', 'cancelled'],
  paid: [],
  cancelled: [],
};

export function canTransitionPayout(from: PayoutStatus, to: PayoutStatus): boolean {
  return (PAYOUT_TRANSITIONS[from] as readonly string[]).includes(to);
}

const MAX_PAGE_SIZE = 100;

/**
 * Payout batches: gathering what a practitioner is owed, and recording that it was
 * paid.
 *
 * **Nothing here moves money.** There is no gateway client in this file and no
 * import that could reach one. The company transfers by its own arrangements; this
 * records which consultations that transfer covered, so both sides can reconcile.
 */
@Injectable()
export class PayoutsService {
  constructor(
    @InjectModel(DoctorPayout.name) private readonly payouts: Model<DoctorPayout>,
    private readonly earnings: EarningsService,
    private readonly doctors: DoctorsService,
    private readonly audit: AuditService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PayoutsService.name);
  }

  // ------------------------------------------------------------------ create --

  /**
   * Gathers every unpaid earning consultation in the window into one batch.
   *
   * The totals are summed from the individual splits rather than by applying a rate to
   * the summed gross — see `sumSplits`. A batch has to reconcile line by line against
   * the consultations it covers, and a total computed a different way from its own
   * lines is a total nobody can explain to the practitioner questioning it.
   */
  async create(
    input: CreatePayoutRequest,
    adminId: Types.ObjectId,
  ): Promise<DoctorPayoutDto> {
    const doctorId = objectIdOr404(input.doctorId);
    const profile = await this.doctors.rawProfile(input.doctorId);
    if (!profile) {
      throw new AppException(ErrorCode.NOT_FOUND, 'No such practitioner.', 404);
    }

    const from = new Date(input.from);
    const to = new Date(input.to);

    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      throw new AppException(ErrorCode.BAD_REQUEST, 'That is not a valid date range.', 400);
    }
    if (from > to) {
      throw new AppException(ErrorCode.BAD_REQUEST, 'The start date is after the end date.', 400);
    }

    const rows = await this.earnings.earningRows(doctorId, { from, to });
    const state = await this.earnings.payoutStateFor(rows.map((row) => row.consultationId));

    // Anything already in a live batch is skipped. The index below is the real guard;
    // this is what makes the common case a clean answer rather than a 409.
    const unpaid = rows.filter((row) => !state.has(row.consultationId.toString()));

    if (unpaid.length === 0) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'There is nothing to pay out for that practitioner in this period.',
        409,
      );
    }

    const totals = sumSplits(unpaid.map((row) => row.split));

    /*
      The rate shown on the batch.

      A batch can span a commission change, in which case its lines carry different
      rates. This is the most common one among them — a label for the screen, not an
      input to the arithmetic, which is already done per line.
    */
    const commissionBps = mostCommon(unpaid.map((row) => row.split.commissionBps));

    let created: DoctorPayoutDocument;

    try {
      created = await this.payouts.create({
        doctorId,
        periodFrom: from,
        periodTo: to,
        consultationIds: unpaid.map((row) => row.consultationId),
        gross: totals.gross,
        commission: totals.commission,
        net: totals.net,
        commissionBps,
        status: 'pending',
        createdByUserId: adminId,
      });
    } catch (error) {
      if (isDuplicateKey(error)) {
        /*
          Another admin batched one of these consultations between our read and our
          write. The unique multikey index arbitrated, which is the whole reason it
          exists — an application-level "is it already paid" check cannot see a
          transaction that has not committed yet, and paying twice is real money.
        */
        this.logger.warn(
          { doctorId: input.doctorId },
          'concurrent payout creation lost at the unique index',
        );

        throw new AppException(
          ErrorCode.CONFLICT,
          'Some of those consultations were just added to another payout. Reload and try again.',
          409,
        );
      }
      throw error;
    }

    await this.audit.record({
      actorId: adminId,
      actorRole: 'admin',
      action: 'payout.created',
      entityType: 'payout',
      entityId: created._id,
      after: {
        doctorId: input.doctorId,
        consultations: unpaid.length,
        gross: totals.gross,
        commission: totals.commission,
        net: totals.net,
      },
    });

    return this.toDto(created, await this.nameFor(doctorId));
  }

  // ------------------------------------------------------------------ update --

  async update(
    payoutId: string,
    input: UpdatePayoutRequest,
    adminId: Types.ObjectId,
  ): Promise<DoctorPayoutDto> {
    const payout = await this.requireById(payoutId);
    const before = payout.status;

    if (input.status && input.status !== payout.status) {
      if (!canTransitionPayout(payout.status, input.status)) {
        throw new AppException(
          ErrorCode.INVALID_TRANSITION,
          `A payout cannot move from ${payout.status} to ${input.status}.`,
          409,
          { from: payout.status, to: input.status },
        );
      }

      payout.status = input.status;

      // Stamped by the server, never accepted from the request. A payout date typed by
      // hand drifts from the transfer it records, and nothing else knows when the
      // money actually moved.
      if (input.status === 'paid') payout.paidAt = new Date();

      if (input.status === 'cancelled') {
        /*
          Releasing the consultations is what makes cancellation mean anything: they
          are owed again and must be batchable again. The ids move rather than
          vanishing, so the voided batch can still answer what it covered — and the
          unique index is partial on `consultationIds.0`, so an emptied array drops
          out of it rather than colliding with every other cancelled batch.
        */
        payout.voidedConsultationIds = payout.consultationIds;
        payout.consultationIds = [];
      }
    }

    if (input.method !== undefined) payout.method = input.method;
    if (input.reference !== undefined) payout.reference = input.reference || null;
    if (input.notes !== undefined) payout.notes = input.notes || null;

    payout.updatedByUserId = adminId;
    await payout.save();

    await this.audit.record({
      actorId: adminId,
      actorRole: 'admin',
      action: 'payout.updated',
      entityType: 'payout',
      entityId: payout._id,
      before: { status: before },
      after: {
        status: payout.status,
        ...(payout.reference ? { reference: payout.reference } : {}),
        ...(payout.method ? { method: payout.method } : {}),
      },
    });

    return this.toDto(payout, await this.nameFor(payout.doctorId));
  }

  // ------------------------------------------------------------------- reads --

  async adminList(query: {
    page?: number;
    limit?: number;
    doctorId?: string;
    status?: PayoutStatus;
  }): Promise<DoctorPayoutList> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, query.limit ?? 20));

    const filter: FilterQuery<DoctorPayout> = {};
    if (query.doctorId) filter['doctorId'] = objectIdOr404(query.doctorId);
    if (query.status) filter['status'] = query.status;

    const [total, rows] = await Promise.all([
      this.payouts.countDocuments(filter),
      this.payouts
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    const names = await this.doctors.namesForProfiles(rows.map((row) => row.doctorId));

    return {
      data: rows.map((row) => this.toDto(row, names.get(row.doctorId.toString()) ?? '')),
      meta: { page, limit, total },
    };
  }

  /** The practitioner's own history. Read-only — see the contract note. */
  async listForDoctor(
    doctorId: Types.ObjectId,
    query: { page?: number; limit?: number },
  ): Promise<DoctorPayoutList> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, query.limit ?? 20));

    const [total, rows] = await Promise.all([
      this.payouts.countDocuments({ doctorId }),
      this.payouts
        .find({ doctorId })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    const name = await this.nameFor(doctorId);

    return {
      data: rows.map((row) => this.toDto(row, name)),
      meta: { page, limit, total },
    };
  }

  /**
   * One row per practitioner who earned anything in the window.
   *
   * Practitioners with nothing in the period are omitted rather than listed as zero:
   * this screen exists to answer "who do we owe", and a page of zeroes buries it.
   */
  async summary(window: { from: Date; to: Date }): Promise<PayoutSummary> {
    // Two queries for the whole screen, whatever the size of the roster: every earning
    // row in the window, then the payout state of all of them at once. Asking per
    // practitioner would be two round trips each.
    const rows = await this.earnings.allEarningRows(window);
    const state = await this.earnings.payoutStateFor(rows.map((row) => row.consultationId));

    const byDoctor = new Map<string, PayoutSummaryRow>();

    for (const row of rows) {
      const key = row.doctorId.toString();

      const current =
        byDoctor.get(key) ??
        ({
          doctorId: key,
          doctorName: '',
          consultations: 0,
          gross: 0,
          commission: 0,
          net: 0,
          pendingPayout: 0,
          paidOut: 0,
        } satisfies PayoutSummaryRow);

      current.consultations += 1;
      current.gross += row.split.gross;
      current.commission += row.split.commission;
      current.net += row.split.net;

      const status = state.get(row.consultationId.toString())?.status ?? 'unpaid';
      if (status === 'paid') current.paidOut += row.split.net;
      else current.pendingPayout += row.split.net;

      byDoctor.set(key, current);
    }

    const present = [...byDoctor.values()];
    const names = await this.doctors.namesForProfiles(
      present.map((row) => new Types.ObjectId(row.doctorId)),
    );

    return {
      // Most owed first — this screen exists to answer "who do we owe". Practitioners
      // with nothing in the period are absent rather than listed as zero, because a
      // page of zeroes buries the answer.
      data: present
        .map((row) => ({ ...row, doctorName: names.get(row.doctorId) ?? 'Unknown' }))
        .sort((a, b) => b.pendingPayout - a.pendingPayout),
    };
  }

  // ---------------------------------------------------------------- internal --

  private async requireById(payoutId: string): Promise<DoctorPayoutDocument> {
    if (!Types.ObjectId.isValid(payoutId)) {
      throw new AppException(ErrorCode.NOT_FOUND, 'No such payout.', 404);
    }

    const payout = await this.payouts.findById(payoutId);
    if (!payout) throw new AppException(ErrorCode.NOT_FOUND, 'No such payout.', 404);

    return payout;
  }

  private async nameFor(doctorId: Types.ObjectId): Promise<string> {
    return (await this.doctors.namesForProfiles([doctorId])).get(doctorId.toString()) ?? '';
  }

  private toDto(record: DoctorPayoutDocument, doctorName: string): DoctorPayoutDto {
    return {
      id: record._id.toString(),
      doctorId: record.doctorId.toString(),
      doctorName,
      periodFrom: record.periodFrom.toISOString(),
      periodTo: record.periodTo.toISOString(),
      // The live list for an active batch; the voided one for a cancelled batch, so a
      // cancelled payout still says how many consultations it had covered.
      consultationCount:
        record.consultationIds.length > 0
          ? record.consultationIds.length
          : record.voidedConsultationIds.length,
      gross: record.gross,
      commission: record.commission,
      net: record.net,
      status: record.status,
      ...(record.method ? { method: record.method } : {}),
      reference: record.reference,
      notes: record.notes,
      paidAt: record.paidAt?.toISOString() ?? null,
      createdAt: (record.get('createdAt') as Date).toISOString(),
    };
  }
}

/** The value that appears most often. Ties resolve to the first seen, which is fine. */
function mostCommon(values: readonly number[]): number {
  const counts = new Map<number, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);

  let best = values[0] ?? 0;
  let bestCount = 0;

  for (const [value, count] of counts) {
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }

  return best;
}

function objectIdOr404(value: string): Types.ObjectId {
  if (!Types.ObjectId.isValid(value)) {
    throw new AppException(ErrorCode.NOT_FOUND, 'No such practitioner.', 404);
  }
  return new Types.ObjectId(value);
}

function isDuplicateKey(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000;
}
