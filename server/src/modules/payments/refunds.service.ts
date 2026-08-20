import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { PinoLogger } from 'nestjs-pino';
import type { Refund as RefundDto, RefundReason } from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { AuditService } from '../audit/audit.module';
import { Payment } from './payment.schema';
import { Refund, type RefundDocument } from './refund.schema';
import { RazorpayService } from './razorpay.service';

export interface RefundRequest {
  paymentId: Types.ObjectId;
  consultationId?: Types.ObjectId | null;
  orderId?: Types.ObjectId | null;
  amount: number;
  reason: RefundReason;
  initiatedBy?: Types.ObjectId | null;
}

export interface RefundOutcome {
  refund: RefundDto;
  /** False when a refund already existed — the caller asked twice. */
  created: boolean;
}

/**
 * Refunds, guarded by a unique index rather than an `if`.
 *
 * CLAUDE.md rule 6 states the mechanism; this is why it has to be the mechanism. A check
 * like "is there already a refund for this consultation?" is a read followed by a write,
 * and two workers can interleave between them — a timeout sweeper and a doctor's reject
 * arriving in the same second both read "no refund yet", both proceed, and the patient
 * is paid twice. Real money, no error anywhere, discovered at reconciliation.
 *
 * With `refunds.consultationId` uniquely indexed, the database arbitrates: one insert
 * wins, the other raises E11000, and the loser is caught here and reported as "already
 * refunded". There is no window because there is no gap between the check and the write —
 * they are the same operation.
 *
 * **The row is written before the gateway is called.** The order matters: if the gateway
 * call came first, a crash between it and the insert would leave money returned with
 * nothing recording it, and the next attempt would return it again. Writing first means
 * the worst case is a row marked `pending` whose gateway call did not happen — visible,
 * reconcilable, and not a double payment.
 */
@Injectable()
export class RefundsService {
  constructor(
    @InjectModel(Refund.name) private readonly refunds: Model<Refund>,
    @InjectModel(Payment.name) private readonly payments: Model<Payment>,
    private readonly razorpay: RazorpayService,
    private readonly audit: AuditService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(RefundsService.name);
  }

  /**
   * Issues a refund, or reports that one already exists.
   *
   * Deliberately **not** transactional with the caller's session. A refund reaches an
   * external system; holding a Mongo transaction open across a network call to Razorpay
   * would put the gateway's latency inside a lock on the consultation. The consultation
   * transition and the refund are separately durable and separately idempotent, which is
   * the trade a distributed system actually allows.
   */
  async issue(request: RefundRequest): Promise<RefundOutcome> {
    const existing = await this.findExisting(request);
    if (existing) {
      this.logger.info(
        { refundId: existing._id.toString(), reason: request.reason },
        'refund already exists — returning the original',
      );
      return { refund: toRefundDto(existing), created: false };
    }

    let record: RefundDocument;
    try {
      record = await this.refunds.create({
        paymentId: request.paymentId,
        consultationId: request.consultationId ?? null,
        orderId: request.orderId ?? null,
        amount: request.amount,
        reason: request.reason,
        status: 'pending',
        initiatedBy: request.initiatedBy ?? null,
      });
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;

      // The other attempt won. This is the concurrency case, and it is the reason the
      // index exists — reaching here means two callers raced and exactly one refund
      // was created, which is the correct outcome.
      const winner = await this.findExisting(request);
      if (winner) {
        this.logger.warn(
          { consultationId: request.consultationId?.toString() },
          'concurrent refund attempt lost at the unique index',
        );
        return { refund: toRefundDto(winner), created: false };
      }

      throw new AppException(
        ErrorCode.ALREADY_REFUNDED,
        'A refund for this already exists.',
        409,
      );
    }

    await this.settle(record);

    await this.audit.record({
      actorId: request.initiatedBy ?? null,
      action: 'refund.initiated',
      entityType: 'refund',
      entityId: record._id,
      after: { amount: record.amount, reason: record.reason, status: record.status },
    });

    return { refund: toRefundDto(record), created: true };
  }

  /**
   * Calls the gateway and records the outcome.
   *
   * A gateway failure leaves the row `pending` rather than deleting it. Deleting would
   * un-guard the consultation and let a retry create a second refund; `pending` is a
   * state an operator can see and re-drive, and it keeps the guard.
   */
  private async settle(record: RefundDocument): Promise<void> {
    const payment = await this.payments.findById(record.paymentId);

    if (!payment?.razorpayPaymentId) {
      // Nothing was ever captured, so there is nothing to send back. Common for a
      // consultation cancelled before payment landed.
      record.status = 'processed';
      record.razorpayRefundId = null;
      await record.save();
      return;
    }

    try {
      const gateway = await this.razorpay.createRefund({
        razorpayPaymentId: payment.razorpayPaymentId,
        amountPaise: record.amount,
      });

      record.razorpayRefundId = gateway.id;
      record.status = gateway.status;
      await record.save();

      payment.status = record.amount >= payment.amount ? 'refunded' : 'partially_refunded';
      await payment.save();
    } catch (error) {
      this.logger.error(
        { err: error, refundId: record._id.toString() },
        'the gateway refused a refund — the row stays pending for re-drive',
      );
      // Left `pending` on purpose. See the method comment.
    }
  }

  private async findExisting(request: RefundRequest): Promise<RefundDocument | null> {
    if (request.consultationId) {
      return this.refunds.findOne({ consultationId: request.consultationId });
    }
    if (request.orderId) return this.refunds.findOne({ orderId: request.orderId });
    return null;
  }

  /** Marks a refund processed from a `refund.processed` webhook. Idempotent. */
  async markProcessed(razorpayRefundId: string): Promise<void> {
    await this.refunds.updateOne(
      { razorpayRefundId, status: { $ne: 'processed' } },
      { $set: { status: 'processed' } },
    );
  }

  async findByConsultation(consultationId: Types.ObjectId): Promise<RefundDto | null> {
    const record = await this.refunds.findOne({ consultationId });
    return record ? toRefundDto(record) : null;
  }
}

export function toRefundDto(record: RefundDocument): RefundDto {
  return {
    id: record._id.toString(),
    paymentId: record.paymentId.toString(),
    ...(record.consultationId ? { consultationId: record.consultationId.toString() } : {}),
    ...(record.orderId ? { orderId: record.orderId.toString() } : {}),
    amount: record.amount,
    reason: record.reason,
    razorpayRefundId: record.razorpayRefundId,
    status: record.status,
    createdAt: (record.get('createdAt') as Date | undefined)?.toISOString() ?? new Date().toISOString(),
  };
}

export function isDuplicateKey(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: number }).code === 11000
  );
}
