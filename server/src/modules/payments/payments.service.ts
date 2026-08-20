import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import { PinoLogger } from 'nestjs-pino';
import type {
  PaymentOrderResponse,
  VerifyPaymentRequest,
  VerifyPaymentResponse,
} from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { AuditService } from '../audit/audit.module';
import { ConsultationsService } from '../consultations/consultations.service';
import { OrdersService } from '../store/orders.service';
import { Payment, type PaymentDocument } from './payment.schema';
import { RazorpayService } from './razorpay.service';
import { RefundsService, isDuplicateKey } from './refunds.service';

/** The Razorpay webhook envelope, as much of it as we read. */
interface WebhookBody {
  event?: string;
  payload?: {
    payment?: { entity?: { id?: string; order_id?: string; method?: string } };
    refund?: { entity?: { id?: string } };
  };
}

/**
 * Payments and the webhook.
 *
 * **The webhook is the only code path that captures a payment** (CLAUDE.md rule 4). The
 * client's `verifyPayment` call updates what the patient sees and writes nothing about
 * whether they paid. v1 let the browser say "I paid" and believed it; the entire
 * separation here exists because that produced both phantom payments and the opposite —
 * real payments the system never noticed, which is what "I paid but nothing happened"
 * means from the patient's side.
 */
@Injectable()
export class PaymentsService {
  constructor(
    @InjectModel(Payment.name) private readonly payments: Model<Payment>,
    @InjectConnection() private readonly connection: Connection,
    private readonly razorpay: RazorpayService,
    private readonly consultations: ConsultationsService,
    private readonly orders: OrdersService,
    private readonly refunds: RefundsService,
    private readonly audit: AuditService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PaymentsService.name);
  }

  /**
   * Creates the Razorpay order the client SDK opens a checkout against.
   *
   * The amount comes from the consultation's **snapshot**, not from the doctor's live
   * fee and certainly not from the request body. A client that could name its own price
   * would be able to pay ₹1 for a ₹499 consultation.
   *
   * Idempotent per consultation: asking twice returns the existing order rather than
   * creating a second one, so a patient who reloads the payment screen does not end up
   * with two orders and a reconciliation problem.
   */
  async createOrder(userId: Types.ObjectId, refId: string): Promise<PaymentOrderResponse> {
    /*
      No `purpose` branch any more, because there is no longer a second purpose to
      branch on. This used to accept `'order'` and answer 501 to it — a leftover from
      phase 5, when the store did not exist. By phase 8 it did, and it created its own
      Razorpay order inside `POST /checkout/order`, because the stock reservation has
      to happen in the same breath as the order. So the 501 stopped being "not built
      yet" and became "this endpoint will never do that", while the contract went on
      advertising the option.

      `ConsultationPaymentPurpose` in `openapi.yaml` now has exactly one member, so
      the narrowing is the type rather than a runtime check, and both generated clients
      stop offering a choice that was never real.
    */
    const consultation = await this.consultations.requireOwnConsultation(refId, userId);

    if (consultation.status !== 'awaiting_payment') {
      throw new AppException(
        ErrorCode.INVALID_TRANSITION,
        'That consultation is not waiting for payment.',
        409,
        { status: consultation.status },
      );
    }

    const existing = await this.payments.findOne({
      consultationId: consultation._id,
      status: 'created',
    });

    if (existing) {
      return {
        razorpayOrderId: existing.razorpayOrderId,
        amount: existing.amount,
        currency: existing.currency,
        keyId: this.razorpay.publishableKey,
        sandbox: !this.razorpay.isLive,
      };
    }

    const order = await this.razorpay.createOrder({
      amountPaise: consultation.snapshot.fee,
      receipt: consultation._id.toString(),
      notes: { consultationId: consultation._id.toString() },
    });

    await this.payments.create({
      purpose: 'consultation',
      userId,
      consultationId: consultation._id,
      amount: order.amount,
      currency: order.currency,
      razorpayOrderId: order.id,
      status: 'created',
    });

    return {
      razorpayOrderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: order.keyId,
      sandbox: !this.razorpay.isLive,
    };
  }

  /**
   * Confirms a sandbox payment without curling the webhook endpoint.
   *
   * Only available when the gateway is not live. The handler reuses the real webhook
   * path so the state machine, idempotency guard and ring fan-out are identical to
   * production traffic.
   */
  async simulateSandboxCapture(
    userId: Types.ObjectId,
    razorpayOrderId: string,
  ): Promise<void> {
    if (this.razorpay.isLive) {
      // Hidden rather than 403 — there is no reason for a live deployment to advertise
      // that this shortcut exists.
      throw new AppException(ErrorCode.NOT_FOUND, 'No such payment.', 404);
    }

    const payment = await this.payments.findOne({ razorpayOrderId, userId });
    if (!payment) {
      throw new AppException(ErrorCode.NOT_FOUND, 'No such payment.', 404);
    }

    const razorpayPaymentId = `pay_sandbox_${payment._id.toString()}`;
    const body = {
      event: 'payment.captured',
      payload: {
        payment: {
          entity: { id: razorpayPaymentId, order_id: razorpayOrderId, method: 'upi' },
        },
      },
    };
    const raw = Buffer.from(JSON.stringify(body), 'utf8');

    await this.handleWebhook(raw, this.razorpay.signWebhook(raw));
  }

  /**
   * The client's post-checkout callback. **Updates UI state only** (task 8).
   *
   * It checks the signature Razorpay handed the browser and reports what the database
   * currently says. It does not mark anything paid, and `awaitingWebhook: true` is the
   * normal answer for the first second or two — the client shows "confirming payment"
   * and polls rather than assuming success.
   */
  async verify(
    userId: Types.ObjectId,
    body: VerifyPaymentRequest,
  ): Promise<VerifyPaymentResponse> {
    const payment = await this.payments.findOne({
      razorpayOrderId: body.razorpayOrderId,
      userId,
    });

    if (!payment) {
      throw new AppException(ErrorCode.NOT_FOUND, 'No such payment.', 404);
    }

    // Razorpay signs `order_id|payment_id` with the key secret for the client callback —
    // a different construction from the webhook signature, which covers the raw body.
    const signatureValid = this.razorpay.verifyWebhookSignature(
      `${body.razorpayOrderId}|${body.razorpayPaymentId}`,
      body.razorpaySignature,
    );

    if (!signatureValid) {
      this.logger.warn(
        { razorpayOrderId: body.razorpayOrderId },
        'client callback presented an invalid signature',
      );
    }

    return {
      signatureValid,
      status: payment.status,
      awaitingWebhook: payment.status === 'created',
    };
  }

  /**
   * The webhook. Unauthenticated by necessity, HMAC-verified by requirement.
   *
   * Verification is over the **raw body bytes**, before anything parses them. A bad
   * signature is refused and logged: it is either a misconfiguration or somebody
   * attempting to mint a captured payment, and both are worth a line in the log.
   */
  async handleWebhook(rawBody: Buffer, signature: string | undefined): Promise<void> {
    if (!this.razorpay.verifyWebhookSignature(rawBody, signature)) {
      this.logger.warn(
        { bytes: rawBody.length, hasSignature: Boolean(signature) },
        'rejected a webhook with a bad signature',
      );
      throw new AppException(ErrorCode.UNAUTHORIZED, 'Invalid webhook signature.', 401);
    }

    let body: WebhookBody;
    try {
      body = JSON.parse(rawBody.toString('utf8')) as WebhookBody;
    } catch {
      throw new AppException(ErrorCode.BAD_REQUEST, 'Malformed webhook payload.', 400);
    }

    const payloadHash = RazorpayService.payloadHash(rawBody);

    switch (body.event) {
      case 'payment.captured':
        await this.onCaptured(body, payloadHash);
        return;
      case 'payment.failed':
        await this.onFailed(body, payloadHash);
        return;
      case 'refund.processed':
        await this.onRefundProcessed(body);
        return;
      default:
        // Razorpay sends events nobody subscribed to; acknowledging them stops it
        // retrying forever, and ignoring an unknown event is safer than guessing.
        this.logger.debug({ event: body.event }, 'ignoring an unsubscribed webhook event');
    }
  }

  /**
   * `payment.captured` — the one transition that takes money.
   *
   * Marking the payment captured and moving the consultation to `ringing` happen in
   * **one transaction** (task 9). Anything less allows the v1 bug: money taken, nothing
   * ringing, and a patient staring at a spinner.
   *
   * Idempotency is the unique index on `razorpayPaymentId`. Razorpay retries until it
   * gets a 2xx, so duplicates are ordinary traffic rather than an attack — a replay
   * finds the id already set, does nothing, and returns success.
   */
  private async onCaptured(body: WebhookBody, payloadHash: string): Promise<void> {
    const entity = body.payload?.payment?.entity;
    const razorpayPaymentId = entity?.id;
    const razorpayOrderId = entity?.order_id;

    if (!razorpayPaymentId || !razorpayOrderId) {
      throw new AppException(ErrorCode.BAD_REQUEST, 'Capture payload is incomplete.', 400);
    }

    const payment = await this.payments.findOne({ razorpayOrderId });
    if (!payment) {
      // An order we never created. Acknowledged rather than retried forever — it is
      // either another environment's traffic or a replay after a database reset.
      this.logger.warn({ razorpayOrderId }, 'capture for an unknown order');
      return;
    }

    if (payment.status === 'captured') {
      this.logger.info(
        { paymentId: payment._id.toString() },
        'duplicate payment.captured — already handled',
      );
      await this.recordDelivery(payment, 'payment.captured', payloadHash);
      return;
    }

    // Set inside the transaction, acted on after it commits. See below.
    let ringOnCommit: Types.ObjectId | null = null;
    let invoiceOnCommit: Types.ObjectId | null = null;

    try {
      await this.connection.transaction(async (session) => {
        // Conditional on the *current* status, so two deliveries arriving together
        // cannot both pass. The second matches nothing and is treated as a replay.
        const claimed = await this.payments
          .findOneAndUpdate(
            { _id: payment._id, status: 'created' },
            {
              $set: {
                status: 'captured',
                razorpayPaymentId,
                method: entity.method ?? null,
              },
              $push: {
                webhookEvents: { event: 'payment.captured', receivedAt: new Date(), payloadHash },
              },
            },
            { new: true, session },
          )
          .exec();

        if (!claimed) {
          this.logger.info(
            { paymentId: payment._id.toString() },
            'concurrent payment.captured lost the race — treating as a replay',
          );
          return;
        }

        if (claimed.consultationId) {
          await this.consultations.markPaidAndRing(
            claimed.consultationId,
            claimed._id,
            session,
          );

          ringOnCommit = claimed.consultationId;
        }

        /*
          A store order. **Stock moves here, inside this transaction** (phase 8,
          task 10), so "paid but nothing reserved" cannot exist — the store's version
          of the v1 bug. If the stock guard refuses, this whole transaction rolls back
          including the capture, and Razorpay retries: we would rather re-process a
          webhook than take money for something we cannot ship.
        */
        if (claimed.orderId) {
          await this.orders.confirmFromWebhook(claimed.orderId, claimed._id, session);
          invoiceOnCommit = claimed.orderId;
        }
      });
    } catch (error) {
      if (isDuplicateKey(error)) {
        // Another delivery set the same `razorpayPaymentId` first. The unique index did
        // its job; there is exactly one capture.
        this.logger.info({ razorpayPaymentId }, 'duplicate capture caught at the unique index');
        return;
      }
      throw error;
    }

    await this.audit.record({
      action: 'payment.captured',
      entityType: 'payment',
      entityId: payment._id,
      after: { status: 'captured', amount: payment.amount },
    });

    /*
      The ring, and it is deliberately **out here**.

      Phase 5 moved the consultation to `ringing` inside the transaction and never told
      anybody — `announceRing` was wired to the free-follow-up path only, so a *paid*
      consultation reached `ringing` in silence and the doctor learned about it from a
      poll. That is the phase-6 headline bug, and it is why the socket ring is worth a
      test of its own rather than being assumed to work because the status changed.

      It cannot move inside the transaction to fix it. An emit inside a transaction goes
      out whether or not the transaction commits, and there is no way to un-ring a
      phone. Announcing after the commit means the worst case is a ring that never
      happens — recoverable, because `GET /doctors/me/consultations/ringing` is the
      declared REST equivalent and the dashboard reads it on load.
    */
    if (ringOnCommit) await this.consultations.ringAfterCapture(ringOnCommit);

    /*
      The invoice, also out here.

      Rendering a PDF inside the transaction would hold it open for the length of a
      font-shaping pass, and a render that failed would roll back a confirmed order and
      its stock. The order is the record; the invoice is a document about it, and it is
      allowed to arrive a moment later. `GET /orders/{id}/invoice` answers 503 until it
      does, which is true rather than reassuring.
    */
    if (invoiceOnCommit) await this.orders.renderInvoiceAfterCapture(invoiceOnCommit);
  }

  private async onFailed(body: WebhookBody, payloadHash: string): Promise<void> {
    const razorpayOrderId = body.payload?.payment?.entity?.order_id;
    if (!razorpayOrderId) return;

    const payment = await this.payments.findOne({ razorpayOrderId });
    if (!payment || payment.status !== 'created') return;

    payment.status = 'failed';
    payment.webhookEvents.push({
      event: 'payment.failed',
      receivedAt: new Date(),
      payloadHash,
    });
    await payment.save();

    await this.audit.record({
      action: 'payment.failed',
      entityType: 'payment',
      entityId: payment._id,
      after: { status: 'failed' },
    });

    // The consultation is deliberately left in `awaiting_payment`. A failed card is
    // usually followed by a successful retry against the same consultation, and moving
    // it to `failed` here would force the patient to start over.
  }

  private async onRefundProcessed(body: WebhookBody): Promise<void> {
    const razorpayRefundId = body.payload?.refund?.entity?.id;
    if (!razorpayRefundId) return;

    await this.refunds.markProcessed(razorpayRefundId);
  }

  /** Records a delivery we recognised as a replay, so the history shows the retries. */
  private async recordDelivery(
    payment: PaymentDocument,
    event: string,
    payloadHash: string,
  ): Promise<void> {
    await this.payments.updateOne(
      { _id: payment._id },
      { $push: { webhookEvents: { event, receivedAt: new Date(), payloadHash } } },
    );
  }
}
